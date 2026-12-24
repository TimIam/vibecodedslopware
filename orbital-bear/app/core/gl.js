// Small WebGL2 helpers shared by the painted avatars.
import { between, mixCrown } from './santa.js';
export function context(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('this browser has graphics acceleration (WebGL) turned off');
  return gl;
}
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s); gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const loc = {}; const at = (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)));
  return { p, at, use: () => gl.useProgram(p), set(values) {
    for (const n in values) { const v = values[n], l = at(n); if (l === null) continue;
      if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2f(l, ...v); else if (v.length === 3) gl.uniform3f(l, ...v); else gl.uniform4f(l, ...v); }
  }, sampler(n, unit) { gl.uniform1i(at(n), unit); } };
}
export async function image(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('missing art: ' + url.split('/').pop());
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
}
export function texture(gl, src, mip = true) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, src instanceof ImageBitmap ? 0 : 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (mip) { gl.generateMipmap(gl.TEXTURE_2D); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  return t;
}
export const bind = (gl, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
export function quad(gl, prog) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const l = gl.getAttribLocation(prog.p, 'aPos'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  return () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
}
export const QUAD_VERT = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.,1.); }`;

// Busts are 1.78 art-heights wide and stand on the bottom edge. Fit the shoulders in, whatever
// shape the OBS source is; Close is allowed to crop them.
export function bustView({ frame, room }, w, h) {
  const a = w / h;
  return frame === 2 ? { h: Math.max(1.04, 0.95 / a) * room, bottom: 0.9, a, px: h } : { h: Math.max(frame === 0 ? 1.62 : 1.34, 1.74 / a) * room, bottom: 1, a, px: h };
}
// Shared by the bust shaders: whole-body motion, and the glass bowl with its gold sun visor.
export const BUST_GLSL = `
uniform vec3 uView; uniform float uPx, uBodyRoll, uBodyX, uBob, uZoom, uBreath, uSquash, uShake, uPop;
uniform float uHelmet, uAfk, uTime; uniform vec2 uRing, uRingRad, uDome; uniform float uDomeR; uniform sampler2D uAfkTex;
vec4 over(vec4 top, vec4 bot){ return top + bot*(1.0-top.a); }
float ell(vec2 s, vec2 c, vec2 rad, float edge){ return 1.0 - smoothstep(edge, 1.0, length((s-c)/rad)); }
vec2 bodySpace(vec2 vUv, float A, float yaw){
  vec2 p = vec2(0.5*A + (vUv.x-0.5)*uView.y*uView.x, uView.z - (1.0-vUv.y)*uView.y);
  vec2 P = vec2(0.5*A, 1.35), v = p - P; float c = cos(uBodyRoll), s = sin(uBodyRoll);
  p = P + vec2(c*v.x + s*v.y, -s*v.x + c*v.y);           // lean about a point under the frame
  vec2 foot = vec2(0.5*A, 1.0);
  p = foot + (p-foot)/(1.06*uZoom);
  p.y -= 0.07;                                            // the art runs past the bottom, so a lean never shows its edge
  p.x = foot.x + (p.x-foot.x)/(1.0-0.45*uSquash) - uShake;
  float up = clamp(1.0-p.y, 0.0, 1.4), chest = exp(-pow((p.x-foot.x)/0.38, 2.0))*smoothstep(0.55, 0.88, p.y);
  p.x -= uBodyX*up + yaw*0.03*chest;
  p.y = 1.0 - (1.0-p.y)/(1.0 + 0.006*uBreath + uBob + uSquash);
  return p;
}
vec4 helmet(vec2 p, vec4 bear){
  float on = max(uHelmet, uAfk); if(on < 0.001) return bear;
  vec2 hv = p - uDome; float d = length(hv)/uDomeR, e = length((p-uRing)/uRingRad), px = uPx/uDomeR;
  float inside = 1.0 - smoothstep(1.0-1.5*px, 1.0, d);
  float clip = max(1.0 - smoothstep(uRing.y-0.01, uRing.y+0.005, p.y), 1.0 - smoothstep(0.92, 1.0, e)), g = inside*clip*on;
  vec4 back = vec4(vec3(0.03,0.05,0.09),1.0)*0.24*g + vec4(0.55,0.70,0.90,1.0)*0.22*g*pow(smoothstep(0.55,1.0,d),3.0);
  vec4 col = over(bear, back);
  if(uAfk > 0.001){
    float y = hv.y/uDomeR, x = hv.x/uDomeR, drop = smoothstep(0.0, 0.03, (uAfk*2.3 - 1.15) - y);
    vec3 gold = mix(vec3(0.42,0.22,0.04), vec3(1.0,0.78,0.26), smoothstep(0.9, -0.75, y + 0.45*x));
    gold += vec3(1.0,0.95,0.75)*0.40*exp(-pow((x*0.7 + y + 0.55 - 0.22*sin(uTime*0.6))/0.09, 2.0));
    gold += vec3(0.25,0.35,0.6)*0.25*exp(-pow((y-0.42+0.12*x*x)/0.16,2.0));
    gold *= 1.0 - 0.5*pow(d, 5.0);
    vec2 tuv = vec2(0.5 + x/1.5, 0.5 + (y + 0.02*sin(uTime*1.3))/0.75);
    if(tuv.x>0.0 && tuv.x<1.0 && tuv.y>0.0 && tuv.y<1.0) gold = mix(gold, vec3(0.22,0.10,0.02), texture2D(uAfkTex, tuv).a*0.88);
    float a = drop*inside*clip; col = over(vec4(gold*a, a), col);
  }
  float rim = pow(smoothstep(0.70, 1.0, d), 3.0), ang = atan(hv.y, hv.x);
  float s1 = exp(-pow((d-0.80)/0.040,2.0))*smoothstep(0.55,0.05,abs(ang+2.45)), s2 = exp(-pow((d-0.67)/0.016,2.0))*smoothstep(0.30,0.0,abs(ang+2.55));
  float s3 = exp(-pow((d-0.87)/0.018,2.0))*smoothstep(0.38,0.0,abs(ang-0.55)), edge = smoothstep(0.965,0.99,d);
  float f = clamp(0.03 + 0.34*rim + 0.62*s1 + 0.4*s2 + 0.3*s3 + 0.42*edge, 0.0, 1.0)*g;
  return over(vec4(vec3(0.88,0.94,1.0)*f, f), col);
}`;
export function afkTexture(gl) {
  const c = new OffscreenCanvas(512, 256), x = c.getContext('2d');
  x.font = '900 190px system-ui, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('AFK', 256, 138);
  return texture(gl, c.transferToImageBitmap());
}
export const bustUniforms = (p, view) => ({ uView: [view.a, view.h, view.bottom], uPx: view.h / view.px, uBodyRoll: p.body.roll, uBodyX: p.body.x, uBob: p.body.bob, uZoom: p.body.zoom, uBreath: p.breath, uSquash: p.squash, uShake: p.shake, uPop: p.pop, uHelmet: p.helmet, uAfk: p.afk, uTime: p.t % 1000 });
// The same journey as bodySpace in the shader, the other way: a point on the art to canvas pixels.
export function bustPoint(p, view, A, [x, y], w, h) {
  const up = Math.max(0, Math.min(1.4, 1 - y)); y = 1 - (1 - y) * (1 + 0.006 * p.breath + p.body.bob + p.squash); x += p.body.x * up;
  const fx = 0.5 * A, z = 1.06 * p.body.zoom, Py = 1.35; x = fx + (x + p.shake - fx) * (1 - 0.45 * p.squash) ; y += 0.07;
  x = fx + (x - fx) * z; y = 1 + (y - 1) * z; const c = Math.cos(p.body.roll), s = Math.sin(p.body.roll), dx = x - fx, dy = y - Py;
  x = fx + c * dx - s * dy; y = Py + s * dx + c * dy; return [(0.5 + (x - fx) / (view.h * view.a)) * w, (1 - (view.bottom - y) / view.h) * h];
}
// Where a hat goes on a bust: on his head, or on top of the glass. seat: the spot between his ears, in art heights.
export function bustCrown(p, w, h, { A, neck, seat, half, depth, dome, domeR, k }) {
  const view = bustView(p, w, h), yaw = p.yaw * k, pitch = p.pitch * k, c = Math.cos(p.roll * k), s = Math.sin(p.roll * k);
  const head = (x) => { const rx = x - neck[0], ry = seat[1] - neck[1]; return bustPoint(p, view, A, [neck[0] + (c * rx - s * ry) * (1 + p.pop) + yaw * depth[0], neck[1] + (s * rx + c * ry) * (1 + p.pop) + pitch * depth[1]], w, h); };
  const glass = (x) => bustPoint(p, view, A, [x, dome[1] - domeR * 0.9], w, h);
  return mixCrown(between(head(seat[0] - half), head(seat[0] + half), { yaw, pitch }), between(glass(dome[0] - domeR * 0.44), glass(dome[0] + domeR * 0.44)), Math.max(p.helmet, p.afk));
}
// Where the head is on the canvas (0..1, and radius in canvas heights), for reaction stickers.
export function bustAnchor(p, view, A, centre, r) {
  const z = 1.06 * p.body.zoom, x = (centre[0] - 0.5) * A * z + p.body.x * (1 - centre[1]) + p.yaw * 0.06, y = 1 - (1 - centre[1] - 0.07) * z + p.pitch * 0.04;
  return { x: 0.5 + x / (view.h * view.a), y: 1 - (view.bottom - y) / view.h, r: r * z / view.h };
}
