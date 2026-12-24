// Orbital Bear, full-body puppet.
// The body art (art/the body art, A-pose on transparent) is cut into soft-masked parts, each a
// grid mesh skinned to a small 2D skeleton, so shoulders, elbows, hips and knees bend smoothly.
// The head is the painted bust from art/painted, so his face stays sharp and has every mouth and
// eye drawing. All positions below are pixels in a 1024 x 1536 body (the art is twice that).
import { context, program, image, texture, bind } from '../../core/gl.js';
import { FACE_GLSL, faceConstants, loadFaces, createFrames, url } from '../../core/faces.js';
import { clamp } from '../../core/state.js';
import { between, mixCrown } from '../../core/santa.js';
const ART = new URL('./art/', import.meta.url).href;

const SKEL = {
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
const HEAD = {
  size: [1280, 720], scale: 0.66, offset: [87.1, 2.5],
  nose: [0.5, 0.37],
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

const FRAMES = [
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
function headZone(x, y) { // the fur above the collar ring in the body art: replaced by the close-up head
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
uniform sampler2D uTex, uMask; uniform float uMode, uA;
${FACE_GLSL}
void main(){
  vec4 col = texture2D(uTex, vUv);
  if(uMode > 0.5){
    vec2 s = vec2(vUv.x*uA, vUv.y);
    if(col.a > 0.98) col.rgb = paintFace(col.rgb, s);
    col *= texture2D(uMask, vUv).a;
  }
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
varying vec2 vL; uniform float uHelmet, uAfk, uFront, uDomeR, uTime; uniform sampler2D uAfkTex; uniform vec2 uDome, uRing, uRingRad;
void main(){
  float d = length(vL);
  vec2 p = uDome + vL*uDomeR;
  float inside = 1.0 - smoothstep(0.985, 1.0, d);
  float e = length((p-uRing)/uRingRad);
  float clip = max(1.0 - smoothstep(uRing.y-4.0, uRing.y+2.0, p.y), 1.0 - smoothstep(0.9, 1.0, e));
  float g = inside*clip*max(uHelmet, uAfk);
  vec4 col;
  if(uFront < 0.5){
    col = vec4(vec3(0.04,0.06,0.10), 1.0)*0.30*g + vec4(0.55,0.70,0.90,1.0)*0.25*g*pow(smoothstep(0.55,1.0,d),3.0);
  } else {
    float rim = pow(smoothstep(0.72, 1.0, d), 2.5), ang = atan(vL.y, vL.x);
    float s1 = exp(-pow((d-0.80)/0.045,2.0))*smoothstep(0.55,0.0,abs(ang+2.45));
    float s2 = exp(-pow((d-0.66)/0.02,2.0))*smoothstep(0.30,0.0,abs(ang+2.55));
    float s3 = exp(-pow((d-0.86)/0.02,2.0))*smoothstep(0.35,0.0,abs(ang-0.55));
    float edge = smoothstep(0.955,0.985,d)*(1.0-smoothstep(0.99,1.0,d));
    col = vec4(vec3(0.86,0.93,1.0),1.0)*clamp(0.03 + 0.34*rim + 0.6*s1 + 0.4*s2 + 0.3*s3 + 0.42*edge, 0.0, 1.0)*g;
    if(uAfk > 0.001){
      float drop = smoothstep(0.0, 0.03, (uAfk*2.3 - 1.15) - vL.y);
      vec3 gold = mix(vec3(0.42,0.22,0.04), vec3(1.0,0.78,0.26), smoothstep(0.9, -0.75, vL.y + 0.45*vL.x));
      gold += vec3(1.0,0.95,0.75)*0.40*exp(-pow((vL.x*0.7 + vL.y + 0.55 - 0.22*sin(uTime*0.6))/0.09, 2.0)); gold *= 1.0 - 0.5*pow(d, 5.0);
      vec2 tuv = vec2(0.5 + vL.x/1.5, 0.5 + (vL.y + 0.02*sin(uTime*1.3))/0.75);
      if(tuv.x>0.0 && tuv.x<1.0 && tuv.y>0.0 && tuv.y<1.0) gold = mix(gold, vec3(0.22,0.10,0.02), texture2D(uAfkTex, tuv).a*0.88);
      float a = drop*inside*clip; col = col + vec4(gold*a, a)*(1.0-col.a);
    }
  }
  gl_FragColor = col;
}`;

export async function create(canvas) {
  const gl = context(canvas), prog = program(gl, VERT, FRAG), hprog = program(gl, HVERT, HFRAG), frames = createFrames();
  const [bodyImg, bust, [eyes, mouths, moods]] = await Promise.all([image(ART + 'body.webp'), image(url('bust.webp')), loadFaces(gl)]);
  const [W, H] = SKEL.size, S = 2; // S = art pixels per unit
  const src = new OffscreenCanvas(W * S, H * S), sctx = src.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(bodyImg, 0, 0);
  // one texture per part: the body art with everything outside the part faded out
  function partTexture(mask, x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    const w = (x1 - x0) * S, h = (y1 - y0) * S, img = sctx.getImageData(x0 * S, y0 * S, w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4 + 3; if (d[i]) { const m = mask(x0 + x / S, y0 + y / S); d[i] = m <= 0 ? 0 : d[i] * m; }
    }
    return { tex: texture(gl, img), box: [x0, y0, x1 - x0, y1 - y0] };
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
  const bodyVert = (weights, b) => (x, y) => ({ pos: [x, y], uv: [(x - b[0]) / b[2], (y - b[1]) / b[3]], bw: weights([x, y]) });
  const limbPart = (side, kind) => {
    const s = SKEL[side], k = side.toLowerCase();
    const pts = kind === 'arm' ? [s.shoulder, s.elbow, s.wrist, s.tip] : [s.hip, s.knee, s.ankle, [s.ankle[0], s.ankle[1] + 130]];
    const pad = kind === 'arm' ? 110 : 135;
    const x0 = Math.min(...pts.map((p) => p[0])) - pad, x1 = Math.max(...pts.map((p) => p[0])) + pad;
    const y0 = Math.min(...pts.map((p) => p[1])) - pad, y1 = Math.max(...pts.map((p) => p[1])) + pad;
    const w = kind === 'arm'
      ? (p) => limbWeights(p, s.shoulder, s.elbow, s.wrist, B.chest, B[k + 'u'], B[k + 'f'])
      : (p) => limbWeights(p, s.hip, s.knee, s.ankle, B.hips, B[k + 't'], B[k + 's']);
    const t = partTexture((x, y) => (kind === 'arm' ? armMask : legMask)(side, x, y), x0, y0, x1, y1), b = t.box;
    return { tex: t.tex, mode: 0, ...mesh(b[0], b[1], b[0] + b[2], b[1] + b[3], 22, bodyVert(w, b)) };
  };
  const parts = {
    legL: limbPart('L', 'leg'), legR: limbPart('R', 'leg'), armL: limbPart('L', 'arm'), armR: limbPart('R', 'arm'),
  };
  const tt = partTexture(torsoMask, 150, 200, 880, 960);
  parts.torso = { tex: tt.tex, mode: 0, ...mesh(150, 200, 880, 960, 24, bodyVert((p) => { const c = 1 - sstep(640, 800, p[1]); return [[B.chest, c], [B.hips, 1 - c], [0, 0]]; }, tt.box)) };
  // head: close-up art placed on the body
  const [HW, HH] = HEAD.size, A = HW / HH, k = HEAD.scale;
  const mcan = new OffscreenCanvas(HW / 2, HH / 2);
  const mctx = mcan.getContext('2d'), mimg = mctx.createImageData(mcan.width, mcan.height);
  for (let y = 0; y < mcan.height; y++) for (let x = 0; x < mcan.width; x++) mimg.data[(y * mcan.width + x) * 4 + 3] = 255 * bustHeadMask(x * 2, y * 2);
  mctx.putImageData(mimg, 0, 0);
  const head = { tex: texture(gl, bust), mask: texture(gl, mctx.getImageData(0, 0, mcan.width, mcan.height), false), mode: 1,
    ...mesh(300, 0, 980, 530, 14, (x, y) => {
      const sx = x / HH, sy = y / HH, wh = headWeight(sx, sy, A), nx = HEAD.nose[0] * A, ny = HEAD.nose[1];
      const depth = 0.35 + 0.65 * Math.exp(-((sx - nx) ** 2 + (sy - ny) ** 2) / (0.17 * 0.17));
      return { pos: [HEAD.offset[0] + k * x, HEAD.offset[1] + k * y], uv: [x / HW, y / HH], bw: [[B.chest, 1 - wh], [B.head, wh], [0, 0]], head: [wh, depth, sx - nx] };
    }) };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1.02, -1.02, 1.02, -1.02, -1.02, 1.02, 1.02, 1.02]), gl.STATIC_DRAW);

  // ---- pose ----
  const pose = { lean: 0, vc: null, vh: 0 };
  const ang = Object.fromEntries(LIMBS.map((n) => [n, IDLE[n]])), len = Object.fromEntries(LIMBS.map((n) => [n, 1])); // degrees away from the A-pose, and foreshortening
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
  const mats = new Float32Array(BONES.length * 9), afk = texture(gl, afkImage());
  // the 3D limb directions, seen from the front: an angle on the page and how short the limb looks
  const FROM = { lu: 'RightArm', lf: 'RightForeArm', ru: 'LeftArm', rf: 'LeftForeArm', lt: 'RightUpLeg', ls: 'RightLeg', rt: 'LeftUpLeg', rs: 'LeftLeg' };
  function seen(limbs, n) { const d = limbs?.[FROM[n]]; if (!d) return null; const flat = Math.hypot(d[0], d[1]); return { deg: flat > 0.25 ? Math.atan2(-d[1], d[0]) / DEG : null, len: clamp(flat, 0.6, 1) }; }
  const view = (w, h) => { const a = w / h, f = FRAMES[clamp(frameNow, 0, 2)]; return { f, a, need: Math.max(f.h, (frameNow === 0 ? 480 : frameNow === 1 ? 500 : 300) / a) }; };
  let frameNow = 1, afkNow = 0;

  function render(p, w, h) {
    frameNow = p.frame; const v = view(w, h), kf = pose.vc ? 1 - Math.exp(-p.dt * 6) : 1; pose.vc ||= [...v.f.c];
    // standing on the bottom edge when cropped at the waist, centred otherwise
    pose.vc[0] += (v.f.c[0] - pose.vc[0]) * kf; const z = (pose.zoom ||= { h: v.need, y: v.f.c[1] }); z.h += (v.need - z.h) * kf; z.y += ((frameNow === 1 ? 930 - v.need : v.f.c[1]) - z.y) * kf;
    pose.vh = z.h * p.room; pose.vc[1] = z.y + z.h - pose.vh;
    pose.lean = p.body.roll / DEG * 1.1 + p.tRoll / DEG * 0.35;
    const base = { lu: pose.lean, ru: pose.lean, lt: 0, rt: 0 };
    for (const n of LIMBS) {
      const upper = n[1] === 'u' || n[1] === 't', up = upper ? null : n[0] + (n[1] === 'f' ? 'u' : 't'), s = seen(p.limbs, n); let goal;
      if (s?.deg != null) goal = wrap(s.deg - BIND[n]);
      else if (s) goal = ang[n]; // pointing at the camera: keep the last direction
      else if (!upper && seen(p.limbs, up)?.deg != null) goal = ang[up];
      else goal = (upper ? base[n] : ang[up] - IDLE[up]) + IDLE[n] + (n[1] === 'u' ? (n[0] === 'l' ? -1 : 1) * 1.2 * p.breath : 0);
      ang[n] += wrap(goal - ang[n]) * (1 - Math.exp(-p.dt * 13)); len[n] += ((s?.len ?? 1) - len[n]) * (1 - Math.exp(-p.dt * 9));
    }
    const glass = Math.max(p.helmet, p.afk), limit = 1 - 0.45 * glass; afkNow = p.afk; // keep the ears inside the glass
    setBone('hips', pose.lean * 0.25, 1, [(p.body.x + p.shake) * 900, -p.body.bob * 220]);
    setBone('chest', pose.lean, 1); M[B.chest][5] -= 2.5 * p.breath + p.squash * 120;
    setBone('head', pose.lean + p.roll / DEG * limit);
    for (const n of LIMBS) setBone(n, ang[n], len[n]);
    for (let i = 0; i < BONES.length; i++) { const m = M[i]; mats.set([m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1], i * 9); }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const face = frames(p), vh = [pose.vh * v.a, pose.vh];
    const drawPart = (q) => {
      prog.use(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, q.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.ib);
      let off = 0; for (const [name, size] of [['aPos', 2], ['aUv', 2], ['aW', 3], ['aB', 3], ['aHead', 3]]) { const loc = gl.getAttribLocation(prog.p, name); if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 52, off); } off += size * 4; }
      gl.uniformMatrix3fv(prog.at('uM[0]'), false, mats);
      prog.set({ uViewC: pose.vc, uViewH: vh, uMode: q.mode, uYaw: p.yaw * limit, uPitch: p.pitch * limit, uK: HH * k });
      bind(gl, 0, q.tex); prog.sampler('uTex', 0);
      if (q.mode) { bind(gl, 1, q.mask); bind(gl, 2, eyes); bind(gl, 3, mouths); bind(gl, 4, moods); prog.sampler('uMoods', 4); prog.sampler('uMask', 1); prog.sampler('uEyes', 2); prog.sampler('uMouths', 3); prog.set({ uA: A, ...faceConstants, ...face }); }
      gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_SHORT, 0);
    };
    const drawHelmet = (front) => {
      if (glass < 0.002) return;
      hprog.use(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const loc = gl.getAttribLocation(hprog.p, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix3fv(hprog.at('uChest'), false, mats.subarray(B.chest * 9, B.chest * 9 + 9)); bind(gl, 0, afk); hprog.sampler('uAfkTex', 0);
      hprog.set({ uViewC: pose.vc, uViewH: vh, uDome: SKEL.dome, uDomeR: SKEL.domeR, uRing: SKEL.ring, uRingRad: SKEL.ringRad, uHelmet: p.helmet, uAfk: p.afk, uFront: front, uTime: p.t % 1000 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    drawPart(parts.legL); drawPart(parts.legR); drawHelmet(0); drawPart(head); drawPart(parts.torso); drawHelmet(1); drawPart(parts.armL); drawPart(parts.armR);
  }
  return {
    render,
    anchor(p, w, h) { if (!pose.vc) return null; const a = w / h, q = apply(M[B.head], [510, 170]); return { x: 0.5 + (q[0] - pose.vc[0]) / (2 * pose.vh * a), y: 0.5 + (q[1] - pose.vc[1]) / (2 * pose.vh), r: 160 / (2 * pose.vh) }; },
    crown(p, w, h) {
      if (!pose.vc) return null; const a = w / h, glass = Math.max(p.helmet, p.afk), lim = 1 - 0.45 * glass, px = (m, x, y) => { const q = apply(m, [x, y]); return [(0.5 + (q[0] - pose.vc[0]) / (2 * pose.vh * a)) * w, (0.5 + (q[1] - pose.vc[1]) / (2 * pose.vh)) * h]; };
      const x = 510 + p.yaw * lim * 20, y = HEAD.offset[1] + k * 61 + p.pitch * lim * 14, d = SKEL.dome, r = SKEL.domeR;
      return mixCrown(between(px(M[B.head], x - 81, y), px(M[B.head], x + 81, y), { yaw: p.yaw * lim, pitch: p.pitch * lim }), between(px(M[B.chest], d[0] - r * 0.44, d[1] - r * 0.9), px(M[B.chest], d[0] + r * 0.44, d[1] - r * 0.9)), glass);
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
function afkImage() { const c = new OffscreenCanvas(512, 256), x = c.getContext('2d'); x.font = '900 190px system-ui, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('AFK', 256, 138); return c.transferToImageBitmap(); }
