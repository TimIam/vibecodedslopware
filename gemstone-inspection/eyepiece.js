// Draws the stone: the same path tracer as the Unreal game (optics.js), run in WebGL 2.
// Each pass adds paths to an average, so the picture sharpens while nothing moves. Work is cut to fit the graphics card:
// a slow one draws small while the stone moves, and a full picture in strips once it rests.
import OPTICS from './optics.js';

const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

export const trace = optics => `#version 300 es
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
uniform sampler2D Before; uniform float Done; uniform int Path, Channel, N2, N3, N4, N6, N9, N10; uniform float Size;
out vec4 Colour;
vec4 GemLoad(int i) { return Facts[i]; }
vec3 GemXYZ(vec4 v) { return v.xyz; }
${optics}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); uint seed = GemHash(uint(at.y) * 4096u + uint(at.x));
  uint j = GemHash(seed + uint(Path) * 77u);
  vec2 q = (vec2(at) + vec2(float(j & 0xffffu), float(j >> 16u)) / 65536.0) / Size;
  float now = min(GemMicroscope(q.x * 2.0 - 1.0, q.y * 2.0 - 1.0, seed, Path).x, 24.0);
  float old = Done > 0.0 ? texelFetch(Before, at, 0)[Channel] : 0.0;
  Colour = vec4((old * Done + now) / (Done + 1.0));
}`;

const SHOW = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D Picture; uniform float Exposure, Out;
out vec4 Colour;
vec3 Get(ivec2 i, ivec2 m) { return texelFetch(Picture, clamp(i, ivec2(0), m), 0).xyz; }
void main() {
  vec2 uv = gl_FragCoord.xy / Out; float r = length(uv * 2.0 - 1.0);
  vec2 n = vec2(textureSize(Picture, 0)), p = uv * n - 0.5, f = fract(p); ivec2 i = ivec2(floor(p)), m = ivec2(n) - 1;
  vec3 v = mix(mix(Get(i, m), Get(i + ivec2(1, 0), m), f.x), mix(Get(i + ivec2(0, 1), m), Get(i + ivec2(1, 1), m), f.x), f.y);
  v *= Exposure * (1.0 - 0.22 * r * r * r * r);
  v = clamp(v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14), 0.0, 1.0);
  float a = 1.0 - smoothstep(0.985, 0.997, r);
  Colour = vec4(pow(v, vec3(1.0 / 2.2)) * a, a);
}`;

const SIZES = [768, 640, 512, 384, 288, 208, 160];

export class Eyepiece {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl) throw new Error('no-webgl2');
    this.full = 768; this.enough = 900; this.ready = false; this.reset();
  }
  reset() { this.samples = 0; this.next = 0; this.view = ''; this.seen = -1; this.strip = 0; this.strips = 1; this.paths = 1; this.moved = 0; }
  // Starts the compiler and lets the page go on: the tracer takes a few seconds on some cards.
  async build() {
    const gl = this.gl, made = [];
    // asked for here and not in the constructor: a lost and restored context forgets them
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no-float');
    this.later = gl.getExtension('KHR_parallel_shader_compile');
    for (const [k, src] of [['trace', trace(OPTICS)], ['show_', SHOW]]) {
      const p = gl.createProgram(), parts = [];
      for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); parts.push(s); }
      gl.linkProgram(p); made.push([k, p, parts]);
    }
    for (const [k, p, parts] of made) {
      while (this.later && !gl.isContextLost() && !gl.getProgramParameter(p, this.later.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 60));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + parts.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      const u = {}; for (const n of ['Before', 'Done', 'Path', 'Channel', 'Size', 'Picture', 'Exposure', 'Out']) u[n] = gl.getUniformLocation(p, n);
      gl.useProgram(p); for (const n of [2, 3, 4, 6, 9, 10]) gl.uniform1i(gl.getUniformLocation(p, 'N' + n), n);
      this[k] = { p, u };
    }
    this.facts = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.facts); gl.bufferData(gl.UNIFORM_BUFFER, 736 * 16, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.facts); gl.uniformBlockBinding(this.trace.p, gl.getUniformBlockIndex(this.trace.p, 'Scene'), 0);
    this.vao = gl.createVertexArray(); this.a = this.target(); this.b = this.target(); this.fence = null; this.kind = null; this.budget = 1.5e5; this.beat = 40; this.last = 0; this.ready = true;
  }
  target() { return { tex: this.gl.createTexture(), fbo: this.gl.createFramebuffer(), size: 0 }; }
  fit(t, size) {
    if (t.size === size) return;
    const gl = this.gl; t.size = size; gl.bindTexture(gl.TEXTURE_2D, t.tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    for (const [inside, type] of this.kind ? [this.kind] : [[gl.RGBA32F, gl.FLOAT], [gl.RGBA16F, gl.HALF_FLOAT]]) {
      gl.texImage2D(gl.TEXTURE_2D, 0, inside, size, size, 0, gl.RGBA, type, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { this.kind = [inside, type]; return; }
    }
    throw new Error('no-float');
  }
  // One frame. facts() gives the 736 numbers; view names the picture, so another stone or light starts clean instead of smearing.
  frame(version, view, facts, exposure, now) {
    const gl = this.gl; if (!this.ready || gl.isContextLost()) return;
    // the screen's own rhythm, so that a phone held to 30 pictures a second is not taken for a slow one
    const gone = now - (this.last || now); this.last = now; if (gone > 4) this.beat = Math.min(40, this.beat * 1.002, gone);
    if (this.fence) {
      if (gl.clientWaitSync(this.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;      // still busy with the last pass: do not queue another
      gl.deleteSync(this.fence); this.fence = null;
      // the card's speed is found by trying: more work after a pass that was ready by the next frame, less after a late one
      const ms = now - this.sent, k = this.beat; if (this.work > this.budget * 0.5) this.budget = Math.max(6e3, Math.min(6e6, this.budget * (ms < Math.max(21, k * 1.3) ? 1.25 : ms < Math.max(30, k * 1.8) ? 1 : ms < Math.max(60, k * 3.6) ? 0.75 : 0.45)));
    }
    if (version !== this.seen) {
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.facts); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, facts());
      this.samples = view === this.view ? Math.min(this.samples, 6) : 0; this.seen = version; this.view = view; this.moved = now; this.strip = 0;
    }
    const moving = now - this.moved < 260, can = Math.sqrt(this.budget);
    const size = moving ? Math.min(this.full, SIZES.find(s => s <= can) || 160) : this.full;
    if (this.strip === 0) {
      if (this.a.size !== size) { this.fit(this.a, size); this.fit(this.b, size); this.samples = 0; }
      // a resting picture on a slow card is drawn in strips, each about one frame's work
      this.strips = moving ? 1 : Math.max(1, Math.min(64, Math.ceil(size * size / this.budget)));
      this.paths = moving ? 1 : Math.max(1, Math.min(4, Math.floor(this.budget / (size * size))));
    }
    if (this.samples < this.enough) {
      const s = this.a.size, y0 = Math.floor(s * this.strip / this.strips), y1 = Math.floor(s * (this.strip + 1) / this.strips);
      for (let k = 0; k < this.paths; k++) {
        this.pass(s, y0, y1);
        if (this.strips === 1 || this.strip === this.strips - 1) { [this.a, this.b] = [this.b, this.a]; this.samples++; this.next = (this.next + 1) % 65536; }
      }
      this.strip = (this.strip + 1) % this.strips;
      this.work = s * (y1 - y0) * this.paths; this.sent = now; this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    }
    if (this.samples) this.show(exposure);
  }
  // one more path for every pixel of a strip: red, green and blue each in a draw of their own
  pass(size, y0, y1) {
    const gl = this.gl, u = this.trace.u;
    gl.bindVertexArray(this.vao); gl.useProgram(this.trace.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex); gl.uniform1i(u.Before, 0);
    gl.uniform1f(u.Done, this.samples); gl.uniform1i(u.Path, this.next); gl.uniform1f(u.Size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.b.fbo); gl.viewport(0, 0, size, size); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, size, y1 - y0);
    for (let c = 0; c < 3; c++) { gl.uniform1i(u.Channel, c); gl.colorMask(c === 0, c === 1, c === 2, false); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST);
  }
  show(exposure) {
    const gl = this.gl, u = this.show_.u, out = Math.max(64, Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)));
    if (this.canvas.width !== out) { this.canvas.width = out; this.canvas.height = out; }
    gl.bindVertexArray(this.vao); gl.useProgram(this.show_.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, out, out);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex); gl.uniform1i(u.Picture, 0); gl.uniform1f(u.Exposure, exposure); gl.uniform1f(u.Out, out);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
