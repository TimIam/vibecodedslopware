// Orbital Bear, full-body puppet.
// The body art (art/body.png, A-pose on transparent) is cut into soft-masked parts, each a
// grid mesh skinned to a small 2D skeleton, so shoulders, elbows, hips and knees bend smoothly.
// The head comes from the close-up art (art/base|blink|talk.png) so the face stays sharp and
// keeps its blink and talking frames. All positions below are pixels in body.png (y down).

export const SKEL = {
  size: [1024, 1536],
  hips: [510, 840], waist: [510, 700], neck: [510, 322],
  L: { shoulder: [290, 388], elbow: [168, 545], wrist: [108, 652], tip: [92, 815],
       hip: [432, 860], knee: [330, 1075], ankle: [296, 1390] },   // screen-left limbs
  R: { shoulder: [733, 388], elbow: [860, 547], wrist: [914, 652], tip: [930, 815],
       hip: [590, 860], knee: [694, 1075], ankle: [734, 1390] },   // screen-right limbs
  ring: [510, 300], ringRad: [160, 30],
  dome: [510, 185], domeR: 224,
};
// Close-up head art: where things are in it (UV, radii in art heights) and how it sits on the body.
export const HEAD = {
  size: [1280, 720], scale: 0.66, offset: [87.1, 2.5],
  eyeL: [0.4345, 0.2535], eyeR: [0.5635, 0.2535], eyeRad: [0.05, 0.04],
  mouth: [0.5, 0.475], mouthRad: [0.17, 0.105], nose: [0.5, 0.37],
};
// bone order: parents come first
const BONES = ['hips', 'chest', 'head', 'lu', 'lf', 'ru', 'rf', 'lt', 'ls', 'rt', 'rs'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const PARENT = { hips: null, chest: 'hips', head: 'chest', lu: 'chest', lf: 'lu', ru: 'chest', rf: 'ru', lt: 'hips', ls: 'lt', rt: 'hips', rs: 'rt' };
const PIVOT = {
  hips: SKEL.hips, chest: SKEL.waist, head: SKEL.neck,
  lu: SKEL.L.shoulder, lf: SKEL.L.elbow, ru: SKEL.R.shoulder, rf: SKEL.R.elbow,
  lt: SKEL.L.hip, ls: SKEL.L.knee, rt: SKEL.R.hip, rs: SKEL.R.knee,
};
const END = { lu: SKEL.L.elbow, lf: SKEL.L.wrist, ru: SKEL.R.elbow, rf: SKEL.R.wrist, lt: SKEL.L.knee, ls: SKEL.L.ankle, rt: SKEL.R.knee, rs: SKEL.R.ankle };
const LIMBS = Object.keys(END);
const DEG = Math.PI / 180;
export const BIND = Object.fromEntries(LIMBS.map((k) => [k, Math.atan2(END[k][1] - PIVOT[k][1], END[k][0] - PIVOT[k][0]) / DEG]));
// relaxed pose for limbs the camera cannot see: degrees away from the A-pose (arms hang a little lower)
const IDLE = { lu: -16, lf: -24, ru: 16, rf: 24, lt: 0, ls: 0, rt: 0, rs: 0 };

export const FRAMES = [
  { name: 'Full body', c: [512, 770], h: 900 },
  { name: 'Waist up', c: [512, 410], h: 520 },
  { name: 'Head and shoulders', c: [512, 235], h: 310 },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function segDist(p, a, b) {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
  return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t);
}
const chainDist = (p, pts) => { let d = 1e9; for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(p, pts[i], pts[i + 1])); return d; };

// ---- which pixels belong to which part (0..1, soft edges) ----
function headZone(x, y) { // the fur above the collar ring in body.png: replaced by the close-up head
  const dx = (x - SKEL.ring[0]) / 160;
  const arc = Math.abs(dx) < 1 ? 277 + 45 * Math.sqrt(1 - dx * dx) : 0;
  return Math.max(1 - sstep(238, 244, y), Math.abs(dx) < 1 ? 1 - sstep(arc - 2, arc + 2, y) : 0);
}
function armMask(side, x, y) {
  const s = SKEL[side], p = [x, y], out = side === 'L' ? -1 : 1;
  const cap = 1 - sstep(92, 98, chainDist(p, [s.shoulder, s.elbow, s.wrist, s.tip]));
  // keep off the torso below the armpit; a disc round the shoulder joint stays so the joint has a cap
  const side1 = sstep(-18, -6, (x - s.shoulder[0]) * out);
  const disc = 1 - sstep(64, 72, Math.hypot(x - s.shoulder[0], y - s.shoulder[1]));
  return cap * Math.max(side1, disc);
}
function legMask(side, x, y) {
  const s = SKEL[side], p = [x, y], out = side === 'L' ? -1 : 1;
  const cap = 1 - sstep(118, 126, chainDist(p, [s.hip, s.knee, s.ankle, [s.ankle[0] + out * 10, s.ankle[1] + 120]]));
  const half = sstep(-4, 4, (x - 511) * out);
  return cap * half * sstep(790, 810, y);
}
function torsoMask(x, y) {
  let m = 1 - headZone(x, y);
  for (const side of ['L', 'R']) {
    const s = SKEL[side], out = side === 'L' ? -1 : 1;
    const along = dot(sub([x, y], s.shoulder), norm(sub(s.elbow, s.shoulder)));
    const beyond = sstep(4, 16, (x - s.shoulder[0]) * out);
    const inArm = 1 - sstep(92, 98, chainDist([x, y], [s.shoulder, s.elbow, s.wrist, s.tip]));
    // everything outboard of the shoulder belongs to the arm (which carries its own joint cap)
    m *= 1 - Math.max(beyond * (1 - sstep(640, 700, y)), beyond * inArm * sstep(10, 30, along));
  }
  return m * (1 - sstep(915, 935, y));
}
function bustHeadMask(x, y) { // in the close-up art: fur above its own collar ring
  const dx = (x - 640) / 262;
  const arc = Math.abs(dx) < 1 ? 412 + 88 * Math.sqrt(1 - dx * dx) : 0;
  return Math.max(1 - sstep(364, 372, y), Math.abs(dx) < 1 ? 1 - sstep(arc - 3, arc + 3, y) : 0);
}

// ---- which bones move each point ----
function limbWeights(p, joint, mid, end, parentBone, upper, lower) {
  const dU = norm(sub(mid, joint)), dF = norm(sub(end, mid)), u = norm([dU[0] + dF[0], dU[1] + dF[1]]);
  const wF = sstep(-42, 42, dot(sub(p, mid), u));
  const wC = 1 - sstep(-48, 28, dot(sub(p, joint), dU));
  const wU = Math.max(0, 1 - wF - wC), t = wF + wC + wU;
  return [[parentBone, wC / t], [upper, wU / t], [lower, wF / t]];
}
function headWeight(sx, sy, A) { // sx, sy in close-up art heights
  const wy = 1 - sstep(0.47, 0.63, sy), dx = Math.abs(sx - 0.5 * A);
  return wy * (1 - sstep(0.33, 0.38, dx) * sstep(0.42, 0.50, sy));
}

const VERT = `
attribute vec2 aPos; attribute vec2 aUv; attribute vec3 aW; attribute vec3 aB; attribute vec3 aHead;
uniform mat3 uM[11];
uniform vec2 uViewC, uViewH; uniform float uYaw, uPitch, uK;
varying vec2 vUv; varying vec3 vW;
void main(){
  vec2 p = aPos;
  // head turn and nod: the middle of the face slides further than its outline
  p += aHead.x*uK*vec2(uYaw*0.11*aHead.y - uYaw*0.20*aHead.z*abs(aHead.z), uPitch*0.085*aHead.y);
  vec3 P = vec3(p, 1.0);
  vec2 r = aW.x*(uM[int(aB.x)]*P).xy + aW.y*(uM[int(aB.y)]*P).xy + aW.z*(uM[int(aB.z)]*P).xy;
  vUv = aUv; vW = aW;
  vec2 c = (r - uViewC)/uViewH;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
const FRAG = `
precision highp float;
varying vec2 vUv; varying vec3 vW;
uniform sampler2D uTex, uBlink, uTalk, uMask;
uniform float uMode, uA, uMouth, uBlinkL, uBlinkR, uDebug;
uniform vec2 uEyeL, uEyeR, uEyeRad, uMouthC, uMouthRad;
float ell(vec2 s, vec2 c, vec2 rad){ return 1.0 - smoothstep(0.55, 1.0, length((s-c)/rad)); }
void main(){
  vec4 col;
  if(uMode < 0.5){
    col = texture2D(uTex, vUv);
  } else {
    vec2 s = vec2(vUv.x*uA, vUv.y);
    vec3 c = texture2D(uTex, vUv).rgb;
    c = mix(c, texture2D(uBlink, vUv).rgb, clamp(ell(s,uEyeL,uEyeRad)*uBlinkL + ell(s,uEyeR,uEyeRad)*uBlinkR, 0.0, 1.0));
    c = mix(c, texture2D(uTalk, vUv).rgb, ell(s,uMouthC,uMouthRad)*uMouth);
    float spill = max(0.0, min(c.r, c.b) - c.g);
    float a = (1.0 - smoothstep(0.04, 0.28, spill))*texture2D(uMask, vUv).a;
    c.r -= spill; c.b -= spill;
    col = vec4(c*a, a);
  }
  if(uDebug > 0.5) col.rgb = mix(col.rgb, vW*col.a, 0.6);
  gl_FragColor = col;
}`;
const HVERT = `
attribute vec2 aPos; uniform mat3 uChest; uniform vec2 uViewC, uViewH, uDome; uniform float uDomeR;
varying vec2 vL;
void main(){
  vL = aPos;
  vec2 r = (uChest*vec3(uDome + aPos*uDomeR, 1.0)).xy;
  vec2 c = (r - uViewC)/uViewH; gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
const HFRAG = `
precision highp float;
varying vec2 vL; uniform float uHelmet, uFront, uDomeR; uniform vec2 uDome, uRing, uRingRad;
void main(){
  float d = length(vL);
  vec2 p = uDome + vL*uDomeR;
  float inside = 1.0 - smoothstep(0.985, 1.0, d);
  float e = length((p-uRing)/uRingRad);
  float clip = max(1.0 - smoothstep(uRing.y-4.0, uRing.y+2.0, p.y), 1.0 - smoothstep(0.9, 1.0, e));
  float g = inside*clip*uHelmet;
  vec4 col;
  if(uFront < 0.5){
    col = vec4(vec3(0.04,0.06,0.10), 1.0)*0.30*g + vec4(0.55,0.70,0.90,1.0)*0.25*g*pow(smoothstep(0.55,1.0,d),3.0);
  } else {
    float rim = pow(smoothstep(0.72, 1.0, d), 2.5), ang = atan(vL.y, vL.x);
    float s1 = exp(-pow((d-0.80)/0.045,2.0))*smoothstep(0.55,0.0,abs(ang+2.45));
    float s2 = exp(-pow((d-0.66)/0.02,2.0))*smoothstep(0.30,0.0,abs(ang+2.55));
    float s3 = exp(-pow((d-0.86)/0.02,2.0))*smoothstep(0.35,0.0,abs(ang-0.55));
    float edge = smoothstep(0.955,0.985,d)*(1.0-smoothstep(0.99,1.0,d));
    col = vec4(vec3(0.86,0.93,1.0),1.0)*clamp(0.05 + 0.40*rim + 0.55*s1 + 0.35*s2 + 0.25*s3 + 0.5*edge, 0.0, 1.0)*g;
  }
  gl_FragColor = col;
}`;

const loadImage = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('missing art: ' + url)); i.src = url; });

export const NEUTRAL = {
  live: 0, helmet: 0, frame: 1, mouth: 0, blinkL: 0, blinkR: 0, yaw: 0, pitch: 0, roll: 0, x: 0, lean: 0,
  lu: null, lf: null, ru: null, rf: null, lt: null, ls: null, rt: null, rs: null,   // limb directions, degrees: 0 right, 90 down, -90 up
  lus: 1, lfs: 1, rus: 1, rfs: 1,                                                    // arm foreshortening, 0.5..1
};

export async function createPuppet(canvas, { art = 'art/' } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
  canvas.width = 1200; canvas.height = 1200;
  const compile = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const prog = compile(VERT, FRAG), hprog = compile(HVERT, HFRAG);
  const U = (n) => gl.getUniformLocation(prog, n), HU = (n) => gl.getUniformLocation(hprog, n);

  const [bodyImg, baseImg, blinkImg, talkImg] = await Promise.all(['body.png', 'base.png', 'blink.png', 'talk.png'].map((f) => loadImage(art + f)));
  const tex = (src, premul) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const [W, H] = SKEL.size;
  const src = document.createElement('canvas'); src.width = W; src.height = H;
  const sctx = src.getContext('2d', { willReadFrequently: true }); sctx.drawImage(bodyImg, 0, 0, W, H);
  const body = sctx.getImageData(0, 0, W, H);
  // one texture per part: the body art with everything outside the part faded out
  function partTexture(mask, x0, y0, x1, y1) {
    const out = new ImageData(W, H);
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      const i = (y * W + x) * 4, a = body.data[i + 3]; if (!a) continue;
      const m = mask(x, y); if (m <= 0) continue;
      out.data[i] = body.data[i]; out.data[i + 1] = body.data[i + 1]; out.data[i + 2] = body.data[i + 2]; out.data[i + 3] = a * m;
    }
    return tex(out, true);
  }
  function mesh(x0, y0, x1, y1, cell, vert) { // vert(x,y) -> {pos, uv, bw:[[bone,w]x3], head:[w,depth,dnx]}
    const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), data = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const v = vert(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny), h = v.head || [0, 0, 0];
      data.push(v.pos[0], v.pos[1], v.uv[0], v.uv[1], v.bw[0][1], v.bw[1][1], v.bw[2][1], v.bw[0][0], v.bw[1][0], v.bw[2][0], h[0], h[1], h[2]);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vb, ib, n: idx.length };
  }
  const bodyVert = (weights) => (x, y) => ({ pos: [x, y], uv: [x / W, y / H], bw: weights([x, y]) });
  const limbPart = (side, kind) => {
    const s = SKEL[side], k = side.toLowerCase();
    const pts = kind === 'arm' ? [s.shoulder, s.elbow, s.wrist, s.tip] : [s.hip, s.knee, s.ankle, [s.ankle[0], s.ankle[1] + 130]];
    const pad = kind === 'arm' ? 110 : 135;
    const x0 = Math.min(...pts.map((p) => p[0])) - pad, x1 = Math.max(...pts.map((p) => p[0])) + pad;
    const y0 = Math.min(...pts.map((p) => p[1])) - pad, y1 = Math.max(...pts.map((p) => p[1])) + pad;
    const w = kind === 'arm'
      ? (p) => limbWeights(p, s.shoulder, s.elbow, s.wrist, B.chest, B[k + 'u'], B[k + 'f'])
      : (p) => limbWeights(p, s.hip, s.knee, s.ankle, B.hips, B[k + 't'], B[k + 's']);
    return { tex: partTexture((x, y) => (kind === 'arm' ? armMask : legMask)(side, x, y), x0, y0, x1, y1), mode: 0, ...mesh(x0, y0, x1, y1, 22, bodyVert(w)) };
  };
  const parts = {
    legL: limbPart('L', 'leg'), legR: limbPart('R', 'leg'), armL: limbPart('L', 'arm'), armR: limbPart('R', 'arm'),
    torso: { tex: partTexture(torsoMask, 150, 200, 880, 960), mode: 0,
      ...mesh(150, 200, 880, 960, 24, bodyVert((p) => { const c = 1 - sstep(640, 800, p[1]); return [[B.chest, c], [B.hips, 1 - c], [0, 0]]; })) },
  };
  // head: close-up art placed on the body
  const [HW, HH] = HEAD.size, A = HW / HH, k = HEAD.scale;
  const mcan = document.createElement('canvas'); mcan.width = HW / 2; mcan.height = HH / 2;
  const mctx = mcan.getContext('2d'), mimg = mctx.createImageData(mcan.width, mcan.height);
  for (let y = 0; y < mcan.height; y++) for (let x = 0; x < mcan.width; x++) mimg.data[(y * mcan.width + x) * 4 + 3] = 255 * bustHeadMask(x * 2, y * 2);
  mctx.putImageData(mimg, 0, 0);
  const head = { tex: tex(baseImg, false), blink: tex(blinkImg, false), talk: tex(talkImg, false), mask: tex(mcan, false), mode: 1,
    ...mesh(300, 0, 980, 530, 14, (x, y) => {
      const sx = x / HH, sy = y / HH, wh = headWeight(sx, sy, A), nx = HEAD.nose[0] * A, ny = HEAD.nose[1];
      const depth = 0.35 + 0.65 * Math.exp(-((sx - nx) ** 2 + (sy - ny) ** 2) / (0.17 * 0.17));
      return { pos: [HEAD.offset[0] + k * x, HEAD.offset[1] + k * y], uv: [x / HW, y / HH], bw: [[B.chest, 1 - wh], [B.head, wh], [0, 0]], head: [wh, depth, sx - nx] };
    }) };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1.02, -1.02, 1.02, -1.02, -1.02, 1.02, 1.02, 1.02]), gl.STATIC_DRAW);

  // ---- pose ----
  const target = { ...NEUTRAL };
  const cur = { yaw: 0, pitch: 0, roll: 0, x: 0, lean: 0, mouth: 0, blinkL: 0, blinkR: 0, helmet: 0, live: 0, vc: [...FRAMES[1].c], vh: FRAMES[1].h };
  const ang = Object.fromEntries(LIMBS.map((n) => [n, IDLE[n]])); // degrees away from the A-pose
  const len = { lu: 1, lf: 1, ru: 1, rf: 1, lt: 1, ls: 1, rt: 1, rs: 1 };
  const M = BONES.map(() => [1, 0, 0, 1, 0, 0]); // x' = a x + c y + e, y' = b x + d y + f
  const apply = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  function setBone(name, deg, scale = 1, shift = [0, 0]) {
    const pb = PIVOT[name], par = PARENT[name];
    const pw = par ? apply(M[B[par]], pb) : [pb[0] + shift[0], pb[1] + shift[1]];
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
    let l = [c, s, -s, c];
    if (scale !== 1 && END[name]) { // squash along the bone when the limb points at the camera
      const d = norm(sub(END[name], pb)), q = scale - 1;
      const S = [1 + q * d[0] * d[0], q * d[0] * d[1], q * d[0] * d[1], 1 + q * d[1] * d[1]];
      l = [l[0] * S[0] + l[2] * S[1], l[1] * S[0] + l[3] * S[1], l[0] * S[2] + l[2] * S[3], l[1] * S[2] + l[3] * S[3]];
    }
    M[B[name]] = [l[0], l[1], l[2], l[3], pw[0] - (l[0] * pb[0] + l[2] * pb[1]), pw[1] - (l[1] * pb[0] + l[3] * pb[1])];
  }
  const wrap = (d) => ((d + 180) % 360 + 360) % 360 - 180;
  let debug = 0, last = performance.now(), t = 0, nextBlink = 2, blinkT = -1;
  const mats = new Float32Array(BONES.length * 9);

  function frame(now) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; t += dt;
    const idle = 1 - target.live, want = { ...target };
    want.roll += idle * 0.035 * Math.sin(t * 0.7); want.yaw += idle * 0.12 * Math.sin(t * 0.43); want.pitch += idle * 0.06 * Math.sin(t * 0.61 + 1);
    want.lean += idle * 1.2 * Math.sin(t * 0.5);
    if (idle > 0.5) {
      if (t > nextBlink) { blinkT = t; nextBlink = t + 2 + Math.random() * 4; }
      const b = blinkT < 0 ? 0 : Math.max(0, 1 - Math.abs((t - blinkT) / 0.09 - 1));
      want.blinkL = Math.max(want.blinkL, b); want.blinkR = Math.max(want.blinkR, b);
    }
    const ease = (key, rate) => { cur[key] += (want[key] - cur[key]) * (1 - Math.exp(-dt * rate)); };
    for (const key of ['yaw', 'pitch', 'roll', 'x', 'lean']) ease(key, 12);
    ease('mouth', 28); ease('blinkL', 40); ease('blinkR', 40); ease('helmet', 9);
    const fr = FRAMES[Math.max(0, Math.min(FRAMES.length - 1, Math.round(target.frame)))], kf = 1 - Math.exp(-dt * 5);
    cur.vc[0] += (fr.c[0] - cur.vc[0]) * kf; cur.vc[1] += (fr.c[1] - cur.vc[1]) * kf; cur.vh += (fr.h - cur.vh) * kf;

    // limbs: follow the tracked direction, or hang relaxed off the body when the camera cannot see them
    const breath = Math.sin(t * 1.6);
    const base = { lu: cur.lean, ru: cur.lean, lt: 0, rt: 0 };
    for (const n of LIMBS) {
      const upper = n[1] === 'u' || n[1] === 't', up = upper ? null : n[0] + (n[1] === 'f' ? 'u' : 't');
      let goal;
      if (target[n] != null) goal = wrap(target[n] - BIND[n]);
      else if (!upper && target[up] != null) goal = ang[up];
      else goal = (upper ? base[n] : ang[up] - IDLE[up]) + IDLE[n] + (n[1] === 'u' ? (n[0] === 'l' ? -1 : 1) * 1.2 * breath : 0);
      ang[n] += wrap(goal - ang[n]) * (1 - Math.exp(-dt * 11));
      const ls = target[n + 's'] ?? 1; len[n] += (ls - len[n]) * (1 - Math.exp(-dt * 8));
    }
    const headLimit = 1 - 0.45 * cur.helmet; // keep the ears inside the glass
    setBone('hips', cur.lean * 0.25, 1, [cur.x * 1000, 0]);
    setBone('chest', cur.lean, 1); M[B.chest][5] -= 2.5 * breath;
    setBone('head', cur.lean + cur.roll / DEG * headLimit);
    for (const n of LIMBS) setBone(n, ang[n], len[n]);
    for (let i = 0; i < BONES.length; i++) { const m = M[i]; mats.set([m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1], i * 9); }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const vh = [cur.vh * canvas.width / canvas.height, cur.vh];

    const drawPart = (p) => {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.ib);
      let off = 0;
      for (const [name, size] of [['aPos', 2], ['aUv', 2], ['aW', 3], ['aB', 3], ['aHead', 3]]) {
        const loc = gl.getAttribLocation(prog, name);
        if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 52, off); }
        off += size * 4;
      }
      gl.uniformMatrix3fv(U('uM[0]'), false, mats);
      gl.uniform2f(U('uViewC'), cur.vc[0], cur.vc[1]); gl.uniform2f(U('uViewH'), vh[0], vh[1]);
      gl.uniform1f(U('uMode'), p.mode); gl.uniform1f(U('uDebug'), debug);
      gl.uniform1f(U('uYaw'), cur.yaw * headLimit); gl.uniform1f(U('uPitch'), cur.pitch * headLimit); gl.uniform1f(U('uK'), HH * k);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p.tex); gl.uniform1i(U('uTex'), 0);
      if (p.mode) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p.blink); gl.uniform1i(U('uBlink'), 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, p.talk); gl.uniform1i(U('uTalk'), 2);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, p.mask); gl.uniform1i(U('uMask'), 3);
        gl.uniform1f(U('uA'), A); gl.uniform1f(U('uMouth'), cur.mouth); gl.uniform1f(U('uBlinkL'), cur.blinkL); gl.uniform1f(U('uBlinkR'), cur.blinkR);
        const pt = (v) => [v[0] * A, v[1]];
        for (const [n, v] of [['uEyeL', pt(HEAD.eyeL)], ['uEyeR', pt(HEAD.eyeR)], ['uEyeRad', HEAD.eyeRad], ['uMouthC', pt(HEAD.mouth)], ['uMouthRad', HEAD.mouthRad]]) gl.uniform2f(U(n), v[0], v[1]);
      }
      gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, 0);
    };
    const drawHelmet = (front) => {
      if (cur.helmet < 0.002) return;
      gl.useProgram(hprog);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const loc = gl.getAttribLocation(hprog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix3fv(HU('uChest'), false, mats.subarray(B.chest * 9, B.chest * 9 + 9));
      gl.uniform2f(HU('uViewC'), cur.vc[0], cur.vc[1]); gl.uniform2f(HU('uViewH'), vh[0], vh[1]);
      gl.uniform2f(HU('uDome'), SKEL.dome[0], SKEL.dome[1]); gl.uniform1f(HU('uDomeR'), SKEL.domeR);
      gl.uniform2f(HU('uRing'), SKEL.ring[0], SKEL.ring[1]); gl.uniform2f(HU('uRingRad'), SKEL.ringRad[0], SKEL.ringRad[1]);
      gl.uniform1f(HU('uHelmet'), cur.helmet); gl.uniform1f(HU('uFront'), front);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    drawPart(parts.legL); drawPart(parts.legR);
    drawHelmet(0); drawPart(head); drawPart(parts.torso); drawHelmet(1);
    drawPart(parts.armL); drawPart(parts.armR);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    set(state) {
      for (const key in NEUTRAL) {
        if (!(key in state)) continue;
        const v = state[key];
        if (v === null && NEUTRAL[key] === null) target[key] = null;
        else if (typeof v === 'number' && isFinite(v)) target[key] = v;
      }
    },
    get current() { return { ...cur, ang: { ...ang } }; },
    setDebug(on) { debug = on ? 1 : 0; },
  };
}
