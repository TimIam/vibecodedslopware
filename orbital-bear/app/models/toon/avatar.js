// The bold cartoon bust. Same quad idea as the painted bear, but each reaction is a full drawn face.
import { context, program, image, texture, bind, quad, QUAD_VERT, BUST_GLSL, bustView, bustUniforms, bustAnchor, bustCrown, afkTexture } from '../../core/gl.js';
const ART = new URL('./art/', import.meta.url).href, A = 1280 / 720, pt = (x, y) => [x * A, y];
const RIG = { uNose: pt(0.5, 0.417), uNeck: pt(0.5, 0.66), uRing: pt(0.5, 0.685), uRingRad: [0.44, 0.1], uDome: pt(0.5, 0.33), uDomeR: 0.573,
  uEyeL: pt(0.415, 0.3125), uEyeR: pt(0.584, 0.3125), uEyeRad: [0.11, 0.1], uMouthC: pt(0.5, 0.56), uMouthRad: [0.19, 0.13], uFaceC: pt(0.5, 0.4), uFaceRad: [0.36, 0.3], uEarLC: pt(0.3125, 0.13), uEarRC: pt(0.674, 0.13) };
// rows in faces.webp: 0 blink, 1 talk, 2 shout, 3 happy, 4 angry, 5 shocked, 6 sad, 7 smug
const ROW = { happy: 3, angry: 4, shocked: 5, sad: 6, smug: 7 }, LIDS_FIT = { shocked: 1, sad: 1 };
const FRAG = `
precision highp float; varying vec2 vUv; uniform sampler2D uBase, uFaces; uniform float uYaw, uPitch, uRoll, uTalk, uShout, uBlinkL, uBlinkR; uniform vec3 uEx;
uniform vec2 uNose, uNeck, uEyeL, uEyeR, uEyeRad, uMouthC, uMouthRad, uFaceC, uFaceRad, uEarLC, uEarRC, uEarL, uEarR;
const float A = ${A.toFixed(6)};
${BUST_GLSL}
vec3 cell(vec2 s, float row){ vec2 l = clamp((s*720.0 - vec2(381.0,72.0))/vec2(518.0,432.0), vec2(0.004), vec2(0.996)); return texture2D(uFaces, vec2(l.x, (row+l.y)/8.0)).rgb; }
float headW(vec2 s){ return (1.0 - smoothstep(0.52, 0.68, s.y))*(1.0 - smoothstep(0.40, 0.44, abs(s.x-uNeck.x))*smoothstep(0.50, 0.56, s.y)); }
float blob(vec2 s, vec2 c, float r){ vec2 d = s-c; return exp(-dot(d,d)/(r*r)); }
vec2 disp(vec2 s){
  float w = headW(s), c = cos(uRoll), n = sin(uRoll); vec2 r = s-uNeck, dn = s-uNose;
  float depth = 0.35 + 0.65*exp(-dot(dn,dn)/0.04) - 0.3*(blob(s,uEarLC,0.11)+blob(s,uEarRC,0.11));
  return w*(vec2(c*r.x - n*r.y, n*r.x + c*r.y)*(1.0+uPop) - r + vec2(uYaw*0.11*depth - uYaw*0.20*dn.x*abs(dn.x), uPitch*0.085*depth) + uEarL*blob(s,uEarLC,0.11) + uEarR*blob(s,uEarRC,0.11));
}
void main(){
  vec2 p = bodySpace(vUv, A, uYaw), s = p - disp(p); s = p - disp(s); s = p - disp(s); s = p - disp(s);
  vec2 uv = vec2(s.x/A, s.y); vec4 bear = vec4(0.0);
  if(uv.x>0.0 && uv.x<1.0 && uv.y>0.0 && uv.y<1.0){
    bear = texture2D(uBase, uv);
    if(bear.a > 0.98){ vec3 c = bear.rgb;
      c = mix(c, mix(cell(s, uEx.x), cell(s, uEx.y), 0.0), ell(s,uFaceC,uFaceRad,0.82)*uEx.z);
      c = mix(c, cell(s, 0.0), clamp(ell(s,uEyeL,uEyeRad,0.82)*uBlinkL + ell(s,uEyeR,uEyeRad,0.82)*uBlinkR, 0.0, 1.0));
      float m = ell(s,uMouthC,uMouthRad,0.82); c = mix(c, cell(s, 1.0), m*uTalk); c = mix(c, cell(s, 2.0), m*uShout); bear.rgb = c; }
  }
  gl_FragColor = helmet(p, bear);
}`;
export async function create(canvas) {
  const gl = context(canvas), prog = program(gl, QUAD_VERT, FRAG), draw = quad(gl, prog);
  const [base, faces] = await Promise.all(['bust.webp', 'faces.webp'].map(async (f) => texture(gl, await image(ART + f))));
  prog.use(); prog.set(RIG); ['uBase', 'uFaces', 'uAfkTex'].forEach((n, i) => prog.sampler(n, i)); [base, faces, afkTexture(gl)].forEach((t, i) => bind(gl, i, t));
  let level = 0; const lid = [0, 0];
  return {
    render(p, w, h) {
      // sticky steps, because a cartoon mouth is either this drawing or that one
      const open = p.reaction === 'shocked' && p.mix > 0.5 ? 0 : p.mouth; // his shocked face already gapes
      level = open > (level > 1 ? 0.62 : 0.72) ? 2 : open > (level > 0 ? 0.12 : 0.2) ? 1 : 0;
      const ok = p.mix < 0.5 || LIDS_FIT[p.reaction] ? 1 : 0;
      [p.blinkL, p.blinkR].forEach((b, i) => { lid[i] = b > (lid[i] ? 0.45 : 0.6) ? 1 : 0; });
      const k = 1 - 0.3 * Math.max(p.helmet, p.afk), row = ROW[p.reaction] ?? 3;
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      prog.set({ ...bustUniforms(p, bustView(p.frame, w, h)), uYaw: p.yaw * k, uPitch: p.pitch * k, uRoll: p.roll * k, uTalk: level === 1 ? 1 : 0, uShout: level === 2 ? 1 : 0,
        uBlinkL: lid[0] * ok, uBlinkR: lid[1] * ok, uEx: [row, row, p.mix > 0.5 ? 1 : p.mix * 2], uEarL: [p.ears[0].x, p.ears[0].y], uEarR: [p.ears[1].x, p.ears[1].y] });
      draw();
    },
    anchor: (p, w, h) => bustAnchor(p, bustView(p.frame, w, h), A, [0.5, 0.34], 0.4),
    crown: (p, w, h) => ({ ...bustCrown(p, w, h, { A, neck: RIG.uNeck, seat: pt(0.5, 0.085), half: 0.2, depth: [0.045, 0.03], dome: RIG.uDome, domeR: RIG.uDomeR, k: 1 - 0.3 * Math.max(p.helmet, p.afk) }), ink: '#2a180e' }),
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
