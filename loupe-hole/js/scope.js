// WebGL2 side of the microscope: uploads a stone, keeps the view (tilt, stage, zoom, focus, lamp) and accumulates frames while nothing moves.
import { VS, TRACE, SHOW, MAXP, MAXI } from "./shader.js";
import { CUTS, I3 } from "./gem.js";

export const MODES = { day: 0, dark: 1, bright: 2, fiber: 3, polar: 4, lw: 5, sw: 6, dv: 7, off: 8 };
const EXPOSE = { day: 1.3, dark: 1.35, bright: 1.35, fiber: 1.25, polar: 1, lw: 0.8, sw: 0.8, dv: 0.78, off: 1 };

export async function createScope(canvas, { onLost } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const half = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const later = gl.getExtension("KHR_parallel_shader_compile"); // Windows needs many seconds for the tracer: let the page live meanwhile
  const make = async (fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    while (later && !gl.isContextLost() && !gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 50));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name.replace("[0]", "")] = gl.getUniformLocation(p, x.name); }
    return { p, u };
  };
  const tracer = await make(TRACE), shower = await make(SHOW);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const incTex = tex(gl.NEAREST), textTex = tex(gl.LINEAR), target = tex(gl.LINEAR), fbo = gl.createFramebuffer();
  let W = 0, H = 0, scale = 1, stone = null, dirty = true, frame = 0, still = 0, last = 0, slow = 0, fast = 0;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onLost?.(); });

  const S = {
    rot: I3, pan: [0, 0], mag: 10, focus: 0.3, mode: "day", immersed: false, glow: 0, turn: 0, rim: true, spp: 2, maxFrames: 90,
    get stone() { return stone; }, get scale() { return scale; }, set scale(v) { scale = v; size(); },
    fov: () => 90 / S.mag / (stone ? stone.radius : 3.2), aperture: () => 0.03 + 0.0034 * S.mag, nOut: () => (S.immersed || S.mode === "polar" ? 1.74 : 1),
    touch() { dirty = true; },
    load(st) {
      stone = st; const a = new Float32Array(MAXI * 16);
      st.features.slice(0, MAXI).forEach((f, i) => a.set([...f.c, f.kind, ...f.s, f.seed, ...f.q, ...f.rgb, f.op], i * 16));
      gl.bindTexture(gl.TEXTURE_2D, incTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, MAXI, 0, gl.RGBA, gl.FLOAT, a);
      if (st.inscription) {
        const c = document.createElement("canvas"); c.width = 2048; c.height = 104; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 2048, 104); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 70px 'Sometype Mono', monospace"; x.fillText(st.inscription, 1024, 55, 1960);
        gl.bindTexture(gl.TEXTURE_2D, textTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      }
      dirty = true;
    },
    render(now = 0) { // returns true while there is something new to draw
      if (!stone || gl.isContextLost()) return false;
      if (dirty) { frame = Math.min(frame, 1); if (still > 1) frame = 0; still = 0; dirty = false; } else still++;
      if (still > S.maxFrames) { last = 0; return false; }
      if (last && now > last) { const dt = now - last; if (dt < 3000) { if (dt > 30) { slow++; fast = 0; } else if (dt < 14) { fast++; } if (slow > 12 && scale > 0.35) { scale *= 0.8; slow = 0; size(); } } }
      last = now; draw(); return true;
    },
    draw,
  };
  function size() {
    const r = canvas.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 1.5) * scale, w = Math.max(16, Math.round(r.width * k)), h = Math.max(16, Math.round(r.height * k));
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    gl.bindTexture(gl.TEXTURE_2D, target); gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, W, H, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0); frame = 0; still = 0;
  }
  S.resize = () => { size(); dirty = true; };
  function draw() {
    const { p, u } = tracer, st = stone, cut = CUTS[st.cut]; gl.useProgram(p); gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const f1 = (k, v) => gl.uniform1f(u[k], v), i1 = (k, v) => gl.uniform1i(u[k], v), v3 = (k, v) => gl.uniform3fv(u[k], v);
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uPan, ...S.pan);
    const R = S.rot; gl.uniformMatrix3fv(u.uRot, false, [R[0][0], R[0][1], R[0][2], R[1][0], R[1][1], R[1][2], R[2][0], R[2][1], R[2][2]]); // columns of the inverse
    const fov = S.fov(); f1("uFov", fov); f1("uFocus", S.focus); f1("uAp", S.aperture()); f1("uN", st.n); f1("uNo", S.nOut()); f1("uBi", st.bi || 0); f1("uFrame", still < 1 ? 0 : still); f1("uSoft", st.soft); f1("uGlow", S.glow); f1("uTurn", S.turn);
    f1("uDim", 0.75 * fov / Math.min(W, H)); f1("uPat", st.patAmp || 0); f1("uStr", st.strainAmp || 0); f1("uIns", st.inscription ? 1 : 0);
    i1("uMode", MODES[S.mode]); i1("uNP", cut.planes.length); i1("uNI", Math.min(MAXI, st.features.length)); i1("uSpp", S.spp); i1("uPatT", st.pat || 0); i1("uDvT", st.dv.t); i1("uLwT", st.lw.t || 0); i1("uSwT", st.sw.t || 0); i1("uStrT", st.strain || 0); i1("uFrost", 1); for (const n of [1, 3, 7, 9]) i1("N" + n, n);
    const P = new Float32Array(MAXP * 4); cut.planes.forEach((q, i) => P.set(q, i * 4)); gl.uniform4fv(u.uP, P);
    gl.uniform3f(u.uGird, cut.gird ? cut.gird[0] : 0, cut.gird ? cut.gird[1] : 0, cut.gird ? 1 : 0);
    v3("uAbs", st.abs); v3("uAbsB", st.absB || st.abs); v3("uDvA", st.dv.a); v3("uDvB", st.dv.b); v3("uLwA", st.lw.a); v3("uLwB", st.lw.b || st.lw.a); v3("uSwA", st.sw.a); v3("uSwB", st.sw.b || st.sw.a); v3("uPh", st.ph || [0, 0, 0]); v3("uC", st.axis || [0.28, 0.12, 0.952]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, incTex); i1("uInc", 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textTex); i1("uText", 1);
    const k = frame === 0 ? 1 : still < 1 ? 0.55 : 1 / (still + 1);
    if (half && k < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); frame++;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(shower.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target);
    gl.uniform1i(shower.u.uT, 0); gl.uniform2f(shower.u.uRes, W, H); gl.uniform1f(shower.u.uMul, EXPOSE[S.mode] * (st.expose || 1)); gl.uniform1f(shower.u.uRim, S.rim ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  size();
  return S;
}
