// Draws the stone: the same path tracer as the Unreal game (optics.js), run in WebGL 2.
// Each pass adds paths to an average. An optical microscope is soft but never grainy, so the average is cleaned before it is shown:
// the filter knows how uncertain each point still is and smooths only that much, which leaves edges, and in the end the whole picture, alone.
// Focus and magnification glide to where the player turned them, and the average is carried along instead of started again.
// The picture is a camera's, so it fills its square. As a stereoscope there are two of them, one for each eye, side by side.
// Work is cut to fit the graphics card: a slow one draws small while the stone moves, and a full picture in strips once it rests.
import OPTICS from './optics.js';

const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

const trace = optics => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define float2 vec2
#define float3 vec3
#define float4 vec4
#define lerp mix
#define frac fract
#define atan2 atan
#define GEM_INOUT(T) inout T
#define GEM_OUT(T) out T
layout(std140) uniform Scene { vec4 Facts[736]; };
uniform bool Even; uniform int Path, Channel, N2, N3, N4, N6, N9, N10; uniform float Size;
vec2 Lens, Spare;
out vec4 Colour;
vec4 GemLoad(int i) { return Facts[i]; }
vec3 GemXYZ(vec4 v) { return v.xyz; }
${optics}
float Scatter(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); uint seed = GemHash(uint(at.y) * 4096u + uint(at.x));
  uint j = GemHash(seed + uint(Path) * 77u); vec2 spot = vec2(float(j & 0xffffu), float(j >> 16u)) / 65536.0;
  if (Even) {
    float n = float(Path) + 0.5; vec2 p = vec2(at), off = vec2(Scatter(p), Scatter(p.yx + 47.0));
    Lens = fract(n * vec2(0.7548776662, 0.5698402910) + off); Spare = fract(n * vec2(0.6180339887, 0.4142135624) + off.yx); spot = fract(n * vec2(0.7320508076, 0.2360679775));
  }
  vec2 q = (vec2(at) + spot) / Size;
  Colour = vec4(min(GemMicroscope(q.x * 2.0 - 1.0, q.y * 2.0 - 1.0, seed, Path).x, 24.0));
}`;

const TWO = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D Picture, Squares; layout(location = 0) out vec4 A; layout(location = 1) out vec4 B;
`;
// adds one path for every point to the average and to the average of the squares; A.a counts the paths. The tracer must not do this itself:
// with two pictures to write to, Chrome on Windows compiles it a second time at the first draw, three seconds more
const ADD = TWO + `uniform sampler2D One; uniform bool Fresh;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec3 now = texelFetch(One, at, 0).rgb; vec4 old = Fresh ? vec4(0.0) : texelFetch(Picture, at, 0); vec3 two = Fresh ? vec3(0.0) : texelFetch(Squares, at, 0).rgb;
  A = vec4((old.rgb * old.a + now) / (old.a + 1.0), old.a + 1.0); B = vec4((two * old.a + now * now) / (old.a + 1.0), 1.0);
}`;
// the average as it would be after a change of magnification or position: seen straight down, that is only a shift and a scale
const CARRY = TWO + `uniform vec4 Move; uniform float Size, Most;
void main() {
  vec2 p = gl_FragCoord.xy / Size * 2.0 - 1.0; p = (p * Move.z + Move.xy) * 0.5 + 0.5; ivec2 m = textureSize(Picture, 0) - 1;
  if (min(p.x, p.y) < 0.0 || max(p.x, p.y) > 1.0) { A = B = vec4(0.0); return; }
  p = p * vec2(m + 1) - 0.5; vec2 f = fract(p); ivec2 i = ivec2(floor(p)); A = B = vec4(0.0);
  for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1), at = clamp(i + o, ivec2(0), m); float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y); A += w * texelFetch(Picture, at, 0); B += w * texelFetch(Squares, at, 0); }
  A.a = min(floor(A.a), Most);
}`;
const NEAR = `
#define AT(s, x, y) texelFetch(s, clamp(at + ivec2(x, y), ivec2(0), m), 0)
`;
// how uncertain each colour of each point is: from its neighbours at first, from its own paths once there are enough
const DOUBT = TWO + NEAR + `void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), m = textureSize(Picture, 0) - 1; vec4 c = AT(Picture, 0, 0); vec3 a = vec3(0.0), b = vec3(0.0); float n = max(c.a, 1.0);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { a += AT(Picture, x, y).rgb; b += AT(Squares, x, y).rgb; }
  vec3 own = max(vec3(0.0), AT(Squares, 0, 0).rgb - c.rgb * c.rgb), near = max(vec3(0.0), b / 25.0 - a * a / 625.0);
  A = c; B = vec4(mix(near, own, clamp((n - 4.0) / 16.0, 0.0, 0.9)) / n, 1.0);
}`;
// one round of an edge-keeping blur; three rounds with wider and wider steps reach 14 points out
const CLEAN = TWO + NEAR + `uniform int Step;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), m = textureSize(Picture, 0) - 1; vec4 c = AT(Picture, 0, 0); vec3 doubt = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) doubt += AT(Squares, x, y).rgb * (x == 0 ? 0.5 : 0.25) * (y == 0 ? 0.5 : 0.25);
  vec3 r = 1.0 / ((c.a < 8.0 ? 30.0 : 16.0) * doubt + 1e-7 + 9e-6 * c.rgb * c.rgb), s = vec3(0.0), v = vec3(0.0), w = vec3(0.0);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec3 t = AT(Picture, x * Step, y * Step).rgb, q = AT(Squares, x * Step, y * Step).rgb, d = t - c.rgb;
    float h = (x == 0 ? 0.375 : abs(x) == 1 ? 0.25 : 0.0625) * (y == 0 ? 0.375 : abs(y) == 1 ? 0.25 : 0.0625) * exp(-0.5 * dot(d * d, r));
    vec3 k = h / (1.0 + q / (4.0 * doubt + 1e-9)); s += t * k; w += k; v += k * k * q;      // a stray bright path counts for little
  }
  A = vec4(s / w, c.a); B = vec4(v / (w * w), 1.0);
}`;
const SHOW = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D Picture; uniform float Exposure, Out, Left;
out vec4 Colour;
vec4 Weights(float f) { vec4 d = vec4(1.0 + f, f, 1.0 - f, 2.0 - f), n = ((7.0 * d - 12.0) * d * d + 16.0 / 3.0) / 6.0, o = (((-7.0 / 3.0 * d + 12.0) * d - 20.0) * d + 32.0 / 3.0) / 6.0; return vec4(o.x, n.y, n.z, o.w); }
void main() {
  vec2 uv = (gl_FragCoord.xy - vec2(Left, 0.0)) / Out; float r = length(uv * 2.0 - 1.0);
  vec2 n = vec2(textureSize(Picture, 0)), p = uv * n - 0.5, f = fract(p); ivec2 i = ivec2(floor(p)), m = ivec2(n) - 1;
  vec4 X = Weights(f.x), Y = Weights(f.y); vec3 v = vec3(0.0), halo = vec3(0.0);      // smooth between points, so that no square dots show
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) v += X[x] * Y[y] * texelFetch(Picture, clamp(i + ivec2(x, y) - 1, ivec2(0), m), 0).rgb;
  // glass lenses spread a little of the light round bright spots
  for (int k = 0; k < 16; k++) { float a = float(k) * 2.39996; halo += texelFetch(Picture, clamp(ivec2(uv * n + n.x * 0.004 * sqrt(float(k) + 0.5) * 1.6 * vec2(cos(a), sin(a))), ivec2(0), m), 0).rgb; }
  v = max(v, 0.0) * 0.94 + halo * 0.06 / 16.0;
  v *= Exposure * (1.0 - 0.03 * r * r * r * r);
  v = clamp(v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14), 0.0, 1.0);
  Colour = vec4(pow(v, vec3(1.0 / 2.2)), 1.0);
}`;

// what belongs to one eye's picture; everything else is shared
const OWN = ['a', 'b', 'samples', 'next', 'view', 'seen', 'strip', 'strips', 'paths', 'moved', 'gliding', 'shown', 'want', 'scene'];
const SIZES = [768, 640, 512, 384, 288, 208, 160];

export class Eyepiece {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl) throw new Error('no-webgl2');
    this.full = 768; this.enough = 600; this.ready = false; this.even = true; this.side = 0; this.sides = [{}, {}]; this.reset();
  }
  // changes to the other eye's picture
  turn(side) { if (side === this.side) return; for (const k of OWN) this.sides[this.side][k] = this[k]; this.side = side; for (const k of OWN) this[k] = this.sides[side][k]; }
  reset() { for (const s of [1, 0]) { this.turn(s); this.blank(); } }
  blank() { this.want = new Float32Array(736 * 4); this.scene = new Float32Array(736 * 4); this.samples = 0; this.next = 0; this.view = ''; this.seen = -1; this.strip = 0; this.strips = 1; this.paths = 1; this.moved = -1e9; this.gliding = false; this.shown = ''; }
  // Starts the compiler and lets the page go on: the tracer takes a few seconds on some cards.
  async build() {
    const gl = this.gl, made = [];
    // asked for here and not in the constructor: a lost and restored context forgets them
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no-float');
    this.later = gl.getExtension('KHR_parallel_shader_compile');
    for (const [k, src] of [['trace', trace(OPTICS)], ['add', ADD], ['carry_', CARRY], ['doubt', DOUBT], ['clean_', CLEAN], ['show_', SHOW]]) {
      const p = gl.createProgram(), parts = [];
      for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); parts.push(s); }
      gl.linkProgram(p); made.push([k, p, parts]);
    }
    for (const [k, p, parts] of made) {
      while (this.later && !gl.isContextLost() && !gl.getProgramParameter(p, this.later.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 60));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + parts.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      const u = {}; for (const n of ['One', 'Squares', 'Fresh', 'Even', 'Path', 'Channel', 'Size', 'Picture', 'Exposure', 'Out', 'Left', 'Move', 'Most', 'Step']) u[n] = gl.getUniformLocation(p, n);
      gl.useProgram(p); for (const n of [2, 3, 4, 6, 9, 10]) gl.uniform1i(gl.getUniformLocation(p, 'N' + n), n);
      this[k] = { p, u };
    }
    this.facts = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.facts); gl.bufferData(gl.UNIFORM_BUFFER, 736 * 16, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.facts); gl.uniformBlockBinding(this.trace.p, gl.getUniformBlockIndex(this.trace.p, 'Scene'), 0);
    this.vao = gl.createVertexArray(); for (const k of ['c', 'd']) this[k] = this.target(); for (const s of [1, 0]) { this.turn(s); this.a = this.target(); this.b = this.target(); } this.one = this.target(false); this.fence = null; this.kind = null; this.budget = 1.5e5; this.beat = 40; this.last = 0; this.ready = true;
  }
  target(two = true) { const gl = this.gl; return { tex: gl.createTexture(), two: two ? gl.createTexture() : null, fbo: gl.createFramebuffer(), size: 0 }; }
  fit(t, size) {
    if (t.size === size) return;
    const gl = this.gl; t.size = size; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.activeTexture(gl.TEXTURE0);
    for (const [inside, type] of this.kind ? [this.kind] : [[gl.RGBA32F, gl.FLOAT], [gl.RGBA16F, gl.HALF_FLOAT]]) {
      [t.tex, t.two].filter(Boolean).forEach((x, i) => {
        gl.bindTexture(gl.TEXTURE_2D, x);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, size, size, 0, gl.RGBA, type, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0);
      });
      if (t.two) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { this.kind = [inside, type]; return; }
    }
    throw new Error('no-float');
  }
  // Moves the camera's numbers a step towards where the player put them: focus, lens, field and position. Everything else changes at once.
  glide(step) {
    const w = this.want, s = this.scene, at = [0, 1, 2, 7, 11], was = at.map(i => s[i]); s.set(w); let far = false;
    if (step < 1) at.forEach((i, k) => { const field = i === 2, a = field ? Math.log(was[k]) : was[k], b = field ? Math.log(w[i]) : w[i], v = a + (b - a) * step; if (Math.abs(b - v) > (field ? 0.002 : 0.001 * w[2])) { s[i] = field ? Math.exp(v) : v; far = true; } });
    this.gliding = far; const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.facts); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, s);
    return was;
  }
  // One frame. facts(eye) gives the 736 numbers, eye 0 the left or only one and 1 the right one; view names the picture, so another stone or light starts clean instead of smearing.
  frame(version, view, facts, exposure, now, both = false) {
    const gl = this.gl; if (!this.ready || gl.isContextLost()) return;
    // the screen's own rhythm, so that a phone held to 30 pictures a second is not taken for a slow one
    const gone = now - (this.last || now); this.last = now; if (gone > 4) this.beat = Math.min(40, this.beat * 1.002, gone);
    if (this.fence) {
      if (gl.clientWaitSync(this.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;      // still busy with the last pass: do not queue another
      gl.deleteSync(this.fence); this.fence = null;
      // the card's speed is found by trying: more work after a pass that was ready by the next frame, less after a late one
      const ms = now - this.sent, k = this.beat; if (this.busy > this.budget * 0.5) this.budget = Math.max(6e3, Math.min(6e6, this.budget * (ms < Math.max(21, k * 1.3) ? 1.25 : ms < Math.max(30, k * 1.8) ? 1 : ms < Math.max(60, k * 3.6) ? 0.85 : 0.65)));
    }
    this.busy = 0; for (const side of both ? [1, 0] : [0]) { this.turn(side); this.one_(version, view, () => facts(side), exposure, now, gone, both ? 2 : 1); }
    if (this.busy) { this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  }
  // the share of one eye
  one_(version, view, facts, exposure, now, gone, eyes) {
    const budget = this.budget / eyes; let fresh = view !== this.view; const changed = version !== this.seen;
    if (changed || this.gliding) {
      let turned = 0, lit = false;
      if (changed) {
        const w = this.want, f = facts();
        for (let i = 4; i < f.length; i++) if (f[i] !== w[i] && i !== 7 && i !== 11) { if (i < 15) turned = Math.max(turned, Math.abs(f[i] - w[i])); else if ((i > 16 && i < 21) || i === 23 || (i > 55 && i < 64)) lit = true; else fresh = true; }
        w.set(f); this.seen = version; this.view = view;
      }
      const was = this.glide(fresh || turned > 0.3 ? 1 : 1 - Math.exp(-Math.min(gone, 50) / 28)), s = this.scene;
      if (fresh) this.samples = 0;
      else if (this.samples) {
        // How much of the old picture is still true? Magnified or moved across: all of it. Refocused: less and less. Turned: next to nothing, and a trail would show
        const off = turned * 4 / s[2]; let most = Math.max(3, Math.min(24, Math.round(24 - 300 * Math.abs(s[0] - was[0]) / s[2])));
        if (turned) most = off < 0.004 ? 4 : off < 0.03 ? 2 : off < 0.08 ? 1 : 0; if (lit) most = Math.min(most, 2);
        if (most) this.carry(this.a.size, [(s[7] - was[3]) / was[2], (s[11] - was[4]) / was[2], s[2] / was[2]], most); else this.samples = 0;
      }
      this.moved = now; this.strip = 0;
    }
    const moving = now - this.moved < 120, can = Math.sqrt(budget * 1.8);      // two screen pictures for one pass is still smooth enough
    let size = this.full; if (moving && can < size) size = this.a.size && this.a.size <= can * 1.15 && this.a.size >= can * 0.6 ? this.a.size : SIZES.find(s => s <= can && s <= this.full) || 160;
    if (this.strip === 0) {
      if (this.a.size !== size) { if (this.samples) this.carry(size, [0, 0, 1], 2); else for (const t of [this.a, this.b]) this.fit(t, size); }
      // a resting picture on a slow card is drawn in strips, each about one frame's work
      this.strips = moving ? 1 : Math.max(1, Math.min(64, Math.ceil(size * size / budget)));
      this.paths = Math.max(1, Math.min(8, Math.floor(budget / (size * size))));
    }
    let drew = false;
    if (this.samples < this.enough) {
      const s = this.a.size, y0 = Math.floor(s * this.strip / this.strips), y1 = Math.floor(s * (this.strip + 1) / this.strips);
      for (let k = 0; k < this.paths; k++) {
        this.pass(s, y0, y1);
        if (this.strip === this.strips - 1) { [this.a, this.b] = [this.b, this.a]; this.samples++; this.next = (this.next + 1) % 65536; drew = true; }
      }
      this.strip = (this.strip + 1) % this.strips;
      this.busy += s * (y1 - y0) * this.paths; this.sent = now;
    }
    const look = [eyes, exposure, this.canvas.clientWidth, devicePixelRatio].join();
    if (this.samples && (drew || look !== this.shown)) { this.shown = look; this.clean(); this.show(exposure, eyes); }
  }
  // one full-screen draw from picture `from` into picture `to`
  draw(program, from, to, set) {
    const gl = this.gl, { p, u } = this[program]; gl.bindVertexArray(this.vao); gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, from.two); gl.uniform1i(u.Squares, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(u.Picture, 0);
    set?.(u); gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.size, to.size); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  carry(size, move, most) {
    const gl = this.gl; this.fit(this.b, size); this.draw('carry_', this.a, this.b, u => { gl.uniform4f(u.Move, ...move, 0); gl.uniform1f(u.Size, size); gl.uniform1f(u.Most, most); });
    [this.a, this.b] = [this.b, this.a]; this.fit(this.b, size); this.samples = Math.min(this.samples, most);
  }
  clean() {
    const s = this.a.size; this.fit(this.c, s); this.fit(this.d, s); this.draw('doubt', this.a, this.c);
    for (const step of [1, 2, 4]) { this.draw('clean_', this.c, this.d, u => this.gl.uniform1i(u.Step, step)); [this.c, this.d] = [this.d, this.c]; }
  }
  // one more path for every pixel of a strip: red, green and blue each in a draw of their own, then added to the average
  pass(size, y0, y1) {
    const gl = this.gl, u = this.trace.u; this.fit(this.one, size);
    gl.bindVertexArray(this.vao); gl.useProgram(this.trace.p); gl.uniform1i(u.Even, this.even ? 1 : 0); gl.uniform1i(u.Path, this.next); gl.uniform1f(u.Size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.one.fbo); gl.viewport(0, 0, size, size); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, size, y1 - y0);
    for (let c = 0; c < 3; c++) { gl.uniform1i(u.Channel, c); gl.colorMask(c === 0, c === 1, c === 2, false); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.one.tex);
    this.draw('add', this.a, this.b, u => { gl.uniform1i(u.One, 2); gl.uniform1i(u.Fresh, this.samples ? 0 : 1); }); gl.disable(gl.SCISSOR_TEST);
  }
  // With two eyes the right one's picture goes on the left: the player crosses their eyes to bring the two together.
  show(exposure, eyes = 1) {
    const gl = this.gl, u = this.show_.u, out = Math.max(64, Math.round(this.canvas.clientWidth / eyes * Math.min(devicePixelRatio || 1, 2))), left = eyes === 2 && !this.side ? out : 0;
    if (this.canvas.width !== out * eyes || this.canvas.height !== out) { this.canvas.width = out * eyes; this.canvas.height = out; }
    gl.bindVertexArray(this.vao); gl.useProgram(this.show_.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(left, 0, out, out);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.c.tex); gl.uniform1i(u.Picture, 0); gl.uniform1f(u.Exposure, exposure); gl.uniform1f(u.Out, out); gl.uniform1f(u.Left, left);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
