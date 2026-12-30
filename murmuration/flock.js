'use strict';
// The flock, the lake, the sky and the controls. Shapes come from shapes.js.
const N = 15000, W = -0.5, SKY = 66;              // birds; water level; length of one evening-to-evening loop of the sky
const TUNE = { hold: 12, gap: 3.4, cross: 5.2, swim: 6.5, dive: 18, wake: 45, skyRate: .45, uiHide: 2.8 };

const cv = document.getElementById('c');
const gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
if (!gl) document.getElementById('name').textContent = 'This needs a browser with WebGL 2.';
const maker = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rnd = maker(7);

const Q = new Float32Array(N * 3), R = new Float32Array(N * 4);
for (let i = 0; i < N; i++) { let x, y, z; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1); Q.set([x, y, z], i * 3); R.set([rnd(), rnd(), rnd(), rnd()], i * 4); }

// ---------- three shapes made by hand ----------
const WH = new Float32Array(N * 4), JE = new Float32Array(N * 4), EA = new Float32Array(N * 4);
const whaleR = s => .012 + .15 * pow(max(0, sin(PI * pow(s, .6))), .72);
for (let i = 0; i < N; i++) {
  { let s, u, d, sh = .1, p = rnd();
    if (p < .72) { do { s = rnd(); } while (rnd() > whaleR(s) / .165); let th = rnd() * PI; if (rnd() < .1) th = -th; const r = whaleR(s); u = cos(th) * r * (cos(th) < 0 && s < .5 ? 1.12 : 1); d = sin(th) * r * .85; sh = cos(th) < -.12 && s < .52 ? (sin(th * 34) > -.1 ? 1 : .15) : .28 * max(0, cos(th)); }
    else if (p < .85) { const w = rnd() * 2 - 1, a = abs(w), c = rnd(); s = .965 + a * .10 + c * .12 * (1 - pow(a, 1.6)) - .03 * (1 - a); u = 0; d = w * .27; sh = .15 + .3 * c; }
    else if (p < .975) { const k = rnd(), c = rnd() - .5, side = rnd() < .72 ? 1 : -1; s = .29 + .2 * k + c * .1 * (1 - k * .65); d = side * (.1 + .24 * k); u = -.07 - .17 * k; sh = side < 0 ? .05 : .25 + .6 * (c > .25); }
    else { const k = rnd(); s = .66 + .05 * k + rnd() * .07 * (1 - k); u = whaleR(s) + .05 * k; d = 0; }
    WH.set([s, u, d, sh], i * 4); }
  { const p = rnd(); let a = rnd() * TAU, b = rnd(), k, sh;
    if (p < .5) { k = sqrt(b); sh = .12 + .45 * k + (sin(a * 8) > .82 ? .4 : 0); } else if (p < .56) { k = 1 + b * .06; sh = 1; }
    else if (p < .82) { a = floor(rnd() * 16) / 16 * TAU; k = 2 + b; sh = .7 + .3 * b; } else { a = floor(rnd() * 4) / 4 * TAU + .5; k = 4 + b; sh = .9; }
    JE.set([k, a, rnd() - .5, sh], i * 4); }
  { const p = rnd(); let f, u, sp, sh = .1;
    if (p < .74) { const side = rnd() < .5 ? 1 : -1, k = pow(rnd(), .85), c = rnd(), lead = .15 + .10 * sin(min(1, k * 1.7) * PI * .5) - .34 * k * k, chord = .30 * (1 - .28 * k); f = lead - c * chord; sp = side * (.05 + k * .98); u = 0;
      if (k > .62) { const n = floor(c * 6), g = (k - .62) / .38, c2 = (n + .5) / 6 + (c * 6 - n - .5) * (1 - .55 * g) / 6; f = lead - c2 * chord * (1 + .75 * g); sp = side * (.05 + (k - .055 * g * abs(n - 1.5)) * .98); } sh = c > .5 && k < .66 ? (sin(k * 95) > .1 ? .85 : .25) : .15 + .2 * c; }
    else if (p < .88) { const s = rnd(), th = rnd() * TAU, r = .085 * pow(sin(PI * clamp(s * .93 + .05, 0, 1)), .7); f = .30 - s * .6; u = cos(th) * r; sp = sin(th) * r; sh = .2; }
    else if (p < .92) { const th = rnd() * TAU, r = .055 * sqrt(rnd()); f = .33 + cos(th) * r * 1.3; u = .025 + sin(th) * r; sp = (rnd() - .5) * .07; sh = 1; }
    else if (p < .93) { const s = rnd(); f = .39 + s * .075; u = .02 - s * s * .035; sp = (rnd() - .5) * .03 * (1 - s); sh = 1.2; }
    else { const s = rnd(), w = rnd() * 2 - 1; f = -.24 - s * .3 * (1 - .15 * w * w); sp = w * (.045 + .17 * s); u = 0; sh = s > .78 ? 1 : .3; }
    EA.set([f, u, sp, sh], i * 4); }
}

// ---------- the path of anything that dives, tabulated by distance ----------
const PC = [[-3, .05], [-2.3, .05], [-1.6, .12], [-1, .2], [-.4, .06], [.05, .08], [.38, .4], [.68, .53], [.95, .3], [1.08, -.15], [1.12, -.8], [1.12, -1.6], [1.12, -2.6], [1.12, -3.4]], PATH = [], STEP = .01, HITX = 1.05;
{ let last = null, acc = 0; for (let j = 1; j < PC.length - 2; j++) for (let k = 0; k < 400; k++) { const t = k / 400, f = c => { const a = PC[j - 1][c], b = PC[j][c], d = PC[j + 1][c], e = PC[j + 2][c]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }, p = [f(0) - .08, f(1)]; if (!last) { PATH.push(p); last = p; continue; } acc += hypot(p[0] - last[0], p[1] - last[1]); last = p; while (acc >= STEP) { PATH.push(p); acc -= STEP; } } }
const pathAt = d => { d = clamp(d / STEP, 0, PATH.length - 3); const i = floor(d), f = d - i, a = PATH[i], b = PATH[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
const LEN = 1.512, SL = 160, slice = new Float32Array((SL + 1) * 4), T3 = [0, 0, 0];
function prepPath(u) { const total = PATH.length * STEP, h0 = 2.55, h = h0 + (total - .05 - h0) * pow(clamp(u, 0, 1), 1.75); for (let k = 0; k <= SL; k++) { const d = h - k / SL * LEN, a = pathAt(d - .03), b = pathAt(d + .03), l = hypot(b[0] - a[0], b[1] - a[1]) || 1; slice.set([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l], k * 4); } }
function warp(back, up, side) { const k = clamp(floor(back / LEN * SL), 0, SL) * 4, tx = slice[k + 2], ty = slice[k + 3], q = up * .86 - side * .51; T3[0] = slice[k] - ty * q; T3[1] = slice[k + 1] + tx * q; T3[2] = up * .51 + side * .86; }

// ---------- spreading the birds over a shape, and moving them with it ----------
const kit = Kit(), D = kit.d, X = kit.ex, M = new Float32Array(9);
function build(S) {
  if (S.data) return; const d = S.data = new Float32Array(N * 4), sh = S.shade = new Float32Array(N), r = maker(S.id.length * 977 + S.id.charCodeAt(1));
  if (S.whale || S.jelly || S.eagle) { const src = S.whale ? WH : S.jelly ? JE : EA; d.set(src); for (let i = 0; i < N; i++) sh[i] = src[i * 4 + 3]; return; }
  if (S.pts) { for (let i = 0; i < N; i++) { const p = S.pts(r); d.set([p[0], p[1], p[2], p[4] || 0], i * 4); sh[i] = p[3]; } return; }
  kit.n = 0; kit.sh = []; kit.w = []; kit.list = 1; S.draw(kit, 1.2); kit.list = null;
  const cum = []; let s = 0; for (const w of kit.w) cum.push(s += max(w, 1e-5));
  const P = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const v = r() * s; let a = 0, b = cum.length - 1; while (a < b) { const m = (a + b) >> 1; cum[m] < v ? a = m + 1 : b = m; }
    const o = a * 13, ty = D[o]; let p = r(), q = r(), c = r(), ny = 0;
    if (ty === 0) { const r0 = D[o + 4], r1 = D[o + 8], g = r0 + (r1 - r0) * p; if (r() > g / max(r0, r1, 1e-6)) p = r0 > r1 ? 1 - sqrt(1 - p) : sqrt(p); q *= TAU; ny = D[o + 10] * cos(q) + X[a * 3 + 1] * sin(q); }
    else if (ty === 1) { const z = p * 2 - 1, t = q * TAU, h = sqrt(1 - z * z); p = cos(t) * h; q = sin(t) * h; c = z; ny = q; }
    d.set([a, p, q, c], i * 4); prim(S, i, P); const f = kit.sh[a]; sh[i] = typeof f === 'function' ? f(p, ty === 2 ? q : ny, P) : f; if (ty !== 2) sh[i] += .16 * ny;
  }
}
function prim(S, i, P) { const j = i * 4, d = S.data, a = d[j], o = a * 13, p = d[j + 1], q = d[j + 2], c = d[j + 3];
  if (D[o] === 0) { const r = D[o + 4] + (D[o + 8] - D[o + 4]) * p, C = cos(q) * r, V = sin(q) * r, e = a * 3; P[0] = D[o + 1] + (D[o + 5] - D[o + 1]) * p + D[o + 9] * C + X[e] * V; P[1] = D[o + 2] + (D[o + 6] - D[o + 2]) * p + D[o + 10] * C + X[e + 1] * V; P[2] = D[o + 3] + (D[o + 7] - D[o + 3]) * p + D[o + 11] * C + X[e + 2] * V; }
  else if (D[o] === 1) { P[0] = D[o + 1] + D[o + 4] * p + D[o + 6] * q; P[1] = D[o + 2] + D[o + 5] * p + D[o + 7] * q; P[2] = D[o + 3] + D[o + 8] * c; }
  else for (let k = 1; k < 4; k++) { const A = D[o + k] + (D[o + 3 + k] - D[o + k]) * p, B = D[o + 9 + k] + (D[o + 6 + k] - D[o + 9 + k]) * p; P[k - 1] = A + (B - A) * q + (c - .5) * .008; } }
let ox = 0, oy = 0;
function prep(S, t, u = -1) { // once per frame, before at()
  if (S.draw) { kit.n = 0; S.draw(kit, t); } if (S.dive) { if (u >= 0) prepPath(u); return; }
  const y = (S.yaw || 0) + (S.turn ? t * S.turn : (S.sway || .22) * sin(t * .42)), p = S.pitch || 0, r = S.roll || 0, s = S.s || 1, cy = cos(y), sy = sin(y), cp = cos(p), sp = sin(p), cr = cos(r), sr = sin(r);
  // roll in the shape's own plane, then turn, then tip
  M.set([(cr * cy) * s, (-sr * cy) * s, sy * s, (cp * sr - sp * sy * cr) * s, (cp * cr + sp * sy * sr) * s, sp * cy * s, (-sp * sr - cp * sy * cr) * s, (-sp * cr + cp * sy * sr) * s, cp * cy * s]);
  ox = (S.pos ? S.pos[0] : 0) + (S.turn || S.pos && !S.sea ? .05 : .14) * sin(t * .31); oy = (S.pos ? S.pos[1] : 0) + (S.sea ? W - .74 : .22) + .025 * sin(t * .8);
}
const P0 = [0, 0, 0];
function at(S, i, t) {
  const j = i * 4, d = S.data;
  if (S.whale) { const s = d[j], w = d[j + 2]; let u = d[j + 1]; if (abs(w) > .1 && s < .56) u += (abs(w) - .1) * .75 * sin(t * 1.5); return warp(s * 1.35, u * 1 + .085 * s * s * sin(t * 2.3 - s * 3.4) / .86, w); }
  if (S.jelly) { const k = d[j], a = d[j + 1], q = d[j + 2], beat = t * 1.9, pu = pow(.5 + .5 * sin(beat), 2); let r, y;
    if (k < 2) { const f = k * PI * .54, sq = 1 - .22 * pu * k * k; r = .4 * sin(f) * sq; y = (.3 + .05 * pu) * cos(f); if (k > 1) { r += .015 * sin(a * 24); y += .02 * sin(a * 12 + t * 2); } }
    else if (k < 4) { const b = k - 2, p2 = pow(.5 + .5 * sin(beat - b * 1.6), 2); r = .385 * (1 - .24 * p2) * (1 - .35 * b) + q * .012; y = -.02 - b * .72; }
    else { const b = k - 4; r = .06 + .05 * sin(b * 5) + q * .11 * (1 - b * .6) + .02 * sin(b * 30 + t * 3); y = .1 - b * .62; }
    const b = k < 2 ? 0 : k - floor(k / 2) * 2, a2 = a + t * .12, tx = r * cos(a2) + b * b * .13 * sin(t * .9 - b * 3.2 + a) + b * .07 * sin(t * .5 - b * 2), z = r * sin(a2), tilt = .16 * sin(t * .4), yy = y - z * .28; T3[0] = .25 * sin(t * .21) + tx * cos(tilt) + yy * sin(tilt); T3[1] = W - .6 + .05 * sin(t * .33) + .035 * sin(beat - 1.1) + yy * cos(tilt) - tx * sin(tilt); T3[2] = z; return; }
  if (S.eagle) { let f = d[j], y = d[j + 1], s = d[j + 2]; const k = max(0, abs(s) - .05), ph = t * 2.5; if (k > 0 && !(f < -.23 && k < .18)) { y += k * .62 * sin(ph) + k * k * .3 * sin(ph - 1.1) + .05 * k; s *= 1 - .13 * abs(sin(ph)) * k; f -= .05 * k * cos(ph); } y -= .055 * sin(ph);
    const ya = -.98 + .25 * sin(t * .3), cy = cos(ya), sy = sin(ya), x = f * cy - s * sy, z = f * sy + s * cy; T3[0] = .16 * sin(t * .23) + x; T3[1] = .24 + .05 * sin(t * .37) + y * .814 + z * .581; T3[2] = -y * .581 + z * .814; return; }
  if (S.pts) { P0[0] = d[j]; P0[1] = d[j + 1]; P0[2] = d[j + 2]; S.move(P0, t, d[j + 3]); } else prim(S, i, P0);
  if (S.dive) return warp(.755 - P0[0], P0[1], P0[2]);
  const x = P0[0], y = P0[1], z = P0[2]; T3[0] = M[0] * x + M[1] * y + M[2] * z + ox; T3[1] = M[3] * x + M[4] * y + M[5] * z + oy; T3[2] = M[6] * x + M[7] * y + M[8] * z;
}

// ---------- flying loose, and swimming loose ----------
function flockAt(i, t) { const j = i * 3, x = Q[j], y = Q[j + 1], z = Q[j + 2], r = .1 + .3 * pow(.5 + .5 * sin(x * 2.7 - t * .8), 1.3), a = x * 2.1 + t * .55, c = cos(a), s = sin(a), yy = y * r * .55, zz = z * r * 1.9;
  T3[0] = x * 1.15 + .3 * sin(t * .27) + .2 * sin(t * .5 + y * 2.4 + z); T3[1] = .28 + yy * c - zz * s * .75 + .17 * sin(x * 2.3 + t * .7) + .06 * sin(x * 5.2 - t * 1.2) + .06 * sin(t * .4); T3[2] = yy * s + zz * c; }
function shoalAt(i, t) { const j = i * 3, x = Q[j], y = Q[j + 1], z = Q[j + 2], m = smooth(-.35, .35, sin(t * .16 + 1)), a = R[i * 4 + 1] * TAU + t * .62, r = .56 + .2 * y + .05 * sin(a * 3 + t); // a turning ring that opens out into a stream
  const X0 = cos(a) * r * 1.12, Y0 = z * .17 + .27 * sin(a + .4) + .04 * sin(a * 2 - t), Z0 = sin(a) * r, q = x * 1.2 + .25 * sin(t * .3), Y1 = .13 * sin(q * 3.1 - t * 1.1) + y * (.12 + .1 * sin(x * 3 + t * .6)), Z1 = z * .3 + .2 * sin(q * 2 + t * .5);
  T3[0] = X0 + (q - X0) * m; T3[1] = W - .72 + Y0 + (Y1 - Y0) * m; T3[2] = Z0 + (Z1 - Z0) * m; }

// ---------- what the flock is doing ----------
const P = new Float32Array(N * 3), V = new Float32Array(N * 3), shade = new Float32Array(N), mode = new Uint8Array(N), since = new Float32Array(N), spray = new Float32Array(N), wet = new Uint8Array(N), wash = new Uint8Array(N);
let T = 0, tod = 4, cur = 0, st = 0, sea = false, under = 0, hit = 99, hitX = 0, wetCount = 0, touring = true, tour = 0, idle = 0, change = 1, pointer = null; // cur: 0 is the loose flock, otherwise shape number + 1
const byId = Object.fromEntries(SHAPES.map((s, i) => [s.id, i]));
const TOUR = ['whale', 'shark', 'turtle', 'octopus', 'eagle', 'horse', 'heart', 'dolphin', 'clownfish', 'submarine', 'butterfly', 'bicycle', 'rocket', 'saturn', 'comet', 'anglerfish', 'jellyfish', 'manta', 'tree', 'elephant', 'balloon', 'hand', 'hummingbird', 'dragon', 'castle', 'galaxy', 'dna', 'serpent', 'seahorse', 'crab', 'ship', 'rabbit', 'cat', 'plane', 'trex', 'tornado', 'dancer', 'flower', 'hourglass', 'skull'].map(id => byId[id]);
function set(n, toSea) { cur = n; st = 0; change = change % 250 + 1; if (n) { build(SHAPES[n - 1]); toSea = !!SHAPES[n - 1].sea; } sea = toSea; showState(); }
function pick(n) { touring = false; idle = 0; if (cur === n + 1) set(0, sea); else { set(n + 1); tour = (TOUR.indexOf(n) + 1) % TOUR.length; } }
function direct() {
  const S = cur ? SHAPES[cur - 1] : null, next = SHAPES[TOUR[tour]];
  if (S && S.dive && st > TUNE.dive) { set(0, true); return; }
  if (!touring) { if (idle > TUNE.wake && !document.activeElement?.closest?.('#ring')) { touring = true; showState(); } return; }
  if (S) { if (!S.dive && st > TUNE.hold) set(0, !!next.sea); }
  else if (st > (direct.dived ? TUNE.swim : sea === (wetCount > N / 2) ? TUNE.gap : TUNE.cross) || st > TUNE.swim) { if (sea && !next.sea && st < TUNE.swim + TUNE.cross && direct.dived) { direct.dived = false; set(0, false); return; } direct.dived = !!next.dive; set(TOUR[tour] + 1); tour = (tour + 1) % TOUR.length; }
}

function step(dt) {
  T += dt; st += dt; idle += dt; hit += dt; direct();
  const S = cur ? SHAPES[cur - 1] : null, u = st / TUNE.dive;
  if (S) prep(S, T, S.dive ? u : -1);
  if (pointer && (pointer[2] += dt) > .7) pointer = null; // a still hawk is forgotten
  // the sky runs slowly, and hurries when a shape wants night, dusk or dawn
  let rate = TUNE.skyRate; if (S && S.sky) { const to = { dusk: 7, night: 38, dawn: 58 }[S.sky], d = (to - tod % SKY + SKY) % SKY; rate = d > 4 && d < SKY - 6 ? 5 : .08; } tod += rate * dt;
  under += ((wetCount > N * .4 || (sea && st > 1.2) ? 1 : 0) - under) * min(1, dt * 1.15); if (!sea && wetCount < N * .6 && !(S && S.dive && u > .7)) under += (0 - under) * min(1, dt * .6);
  const ease = min(1, dt * 6); let wets = 0, hits = 0, hx = 0;
  for (let i = 0; i < N; i++) {
    const j = i * 3, r = i * 4;
    if (mode[i] !== cur && wash[i] !== change && st > R[r] * .9 + (Q[j] + 1) * .55) { mode[i] = cur; since[i] = 0; } // they change over in a wave
    since[i] += dt;
    const on = S && mode[i] === cur && wash[i] !== change, goSea = wash[i] === change || (st > R[r] * .9 + (Q[j] + 1) * .55 ? sea : !!wet[i]);
    let gain = 1.7, sh = .05, top = 1.5;
    if (spray[i] > 0) { spray[i] -= dt; V[j + 1] -= 1.9 * dt; V[j] *= 1 - .5 * dt; if (P[j + 1] < W) spray[i] = 0; }
    else {
      if (on) { at(S, i, T); sh = S.shade[i]; gain = 1.2 + 9 * smooth(.2, 3.2, since[i]); top = 2.6; } else if (goSea) shoalAt(i, T); else flockAt(i, T);
      const loose = on ? 1 - .96 * smooth(.5, 3.2, since[i]) : 1; let ax = (T3[0] - P[j]) * gain, ay = (T3[1] - P[j + 1]) * gain, az = (T3[2] - P[j + 2]) * gain;
      const l = sqrt(ax * ax + ay * ay + az * az); if (l > top) { const f = top / l; ax *= f; ay *= f; az *= f; }
      const w = .16 * loose; ax += w * sin(P[j + 1] * 7 + T * 1.7 + R[r + 1] * 2); ay += w * sin(P[j] * 6 - T * 1.3 + R[r + 2] * 2); az += w * sin(P[j] * 5 + T + R[r + 3] * 6);
      const e = on ? min(1, dt * 11) : ease * .55; V[j] += (ax - V[j]) * e; V[j + 1] += (ay - V[j + 1]) * e; V[j + 2] += (az - V[j + 2]) * e;
    }
    if (pointer) { const dx = P[j] - pointer[0], dy = P[j + 1] - pointer[1], d2 = dx * dx + dy * dy; if (d2 < .1) { const f = (.1 - d2) * 190 * dt / sqrt(d2 + .001); V[j] += dx * f; V[j + 1] += dy * f; } }
    P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
    const diving = on && S.dive && u > .45, y = P[j + 1];
    if (!wet[i] && y < W) {
      if (diving || goSea || wash[i] === change) { // through the surface: most become fish at once, some are thrown up as spray first
        hits++; hx += P[j]; if (diving) { wash[i] = change; since[i] = 0; }
        if (R[r] < (diving ? .42 : .2) && spray[i] <= 0 && V[j + 1] < -.25 && since[i] < 9) { const an = (R[r + 1] - .5) * 2; P[j + 1] = W + .01; spray[i] = 1.6; since[i] = 9; V[j] = an * abs(an) * 1.3 + (R[r + 2] - .5) * .3; V[j + 1] = (.4 + 1.15 * R[r + 3]) * (1.15 - .6 * abs(an)); V[j + 2] = (R[r + 2] - .5) * 1.1; }
        else { wet[i] = 1; V[j] *= .6; V[j + 1] *= .55; }
      } else { P[j + 1] = W + .008; if (V[j + 1] < 0) V[j + 1] *= -.3; }
    } else if (wet[i] && y > W) { if (goSea) { P[j + 1] = W - .012; if (V[j + 1] > 0) V[j + 1] *= -.3; } else { wet[i] = 0; V[j + 1] *= 1.15; hits++; hx += P[j]; } }
    wets += wet[i]; shade[i] += (sh - shade[i]) * min(1, dt * 2.2);
  }
  wetCount = wets; if (hits > 25 && hit > 3.2) { hit = 0; hitX = hx / hits; }
}

// ---------- drawing ----------
const H = '#version 300 es\nprecision highp float;\n';
const VIEW = `uniform float uA,uS,uT,uN,uWs,uUn;const float W=${W.toFixed(2)};
vec2 toNdc(vec2 p){return vec2(p.x*uS/uA,uWs+(p.y-W)*uS);} vec2 toWorld(vec2 n){return vec2(n.x*uA/uS,W+(n.y-uWs)/uS);}
float glass(float x){return mix(-1.4,uWs-.012,uUn)+(.013*sin(x*4.+uT*1.3)+.006*sin(x*11.-uT*2.1))*uUn*uUn;}
float vig(vec2 n){return 1.-.28*dot(n*.72,n*.72);}`;
function prog(vs, fs) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, H + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; }
const FULL = `out vec2 n;void main(){n=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(n,0,1);}`;
const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return s;}`;

const sky = prog(FULL, VIEW + NOISE + `
in vec2 n;out vec4 o;uniform float uSun,uDawn;
void main(){
  vec2 p=toWorld(n);float y=max(0.,p.y-W);
  vec3 lo=mix(vec3(1.,.55,.24),vec3(1.,.66,.52),uDawn),mi=mix(vec3(.86,.33,.36),vec3(.80,.50,.66),uDawn),hi=mix(vec3(.24,.16,.40),vec3(.30,.38,.66),uDawn);
  vec3 c=mix(lo,mi,smoothstep(0.,.55,y));c=mix(c,hi,smoothstep(.35,1.45,y));
  vec3 nt=mix(vec3(.07,.17,.28),vec3(.012,.02,.065),smoothstep(0.,1.1,y));c=mix(c,nt,uN);
  float d=length(p-vec2(-.62,uSun));
  c+=(1.-uN)*vec3(1.,.55,.22)*(.5*exp(-d*2.6)+.35*exp(-d*9.));c=mix(c,vec3(1.,.93,.74),(1.-uN)*smoothstep(.152,.146,d));
  vec2 q=vec2(p.x*.9+uT*.012,y*3.4);float f=fbm(q*1.6+fbm(q*1.1+uT*.01));float cl=smoothstep(.50,.78,f)*smoothstep(.02,.35,y);
  vec3 cc=mix(mix(vec3(1.,.56,.34),vec3(.46,.22,.40),smoothstep(.1,1.1,y)),vec3(.045,.075,.14),uN);c=mix(c,cc,cl*.62);
  vec2 g=p*34.;vec2 id=floor(g);float r=h(id);vec2 off=vec2(h(id+3.1),h(id+7.7))*.7+.15;
  float s=smoothstep(.07*r,.0,length(fract(g)-off))*step(.86,r)*(.6+.4*sin(uT*2.+r*400.));c+=uN*uN*s*(1.-cl)*smoothstep(.1,.6,y);
  float md=length(p-vec2(min(1.18,uA/uS*.7),.80+.25*(uN-1.)));c+=uN*vec3(.35,.55,.75)*.28*exp(-md*4.);c=mix(c,vec3(.93,.95,.9)*(.86+.14*ns(p*22.)),uN*smoothstep(.082,.078,md));
  float h1=.10+.13*fbm(vec2(p.x*1.1+3.,1.)),h2=.015+.12*fbm(vec2(p.x*1.9+11.,5.))+.007*ns(vec2(p.x*60.,0.));
  c=mix(c,mix(mix(vec3(.62,.27,.34),vec3(.56,.38,.52),uDawn),vec3(.03,.07,.13),uN),smoothstep(.004,-.004,y-h1));
  c=mix(c,mix(mix(vec3(.27,.12,.22),vec3(.25,.17,.30),uDawn),vec3(.012,.028,.06),uN),smoothstep(.004,-.004,y-h2));
  o=vec4(c,1);
}`);

// Two passes share this: birds above the water go into the picture that the lake reflects, fish are drawn over the finished water.
const PROJ = `layout(location=0)in vec3 a;layout(location=1)in vec3 v;layout(location=2)in float s;uniform float uWet;out vec2 vn;
vec3 proj(vec3 p){float k=1./(1.-clamp(p.z,-1.4,1.4)*.28),c=uWet>.5?W-.74:.1;return vec3(p.x*k,c+(p.y-c)*k,k);}
bool gone(){return (a.y<W)!=(uWet>.5);}`;
const birds = prog(VIEW + PROJ + `out vec4 c;
void main(){
  int k=gl_VertexID;float side=k<3?1.:-1.;int e=k%3;float id=float(gl_InstanceID),r=fract(id*.61803);
  vec2 d=normalize(v.xy+vec2(.012,.001)),q=vec2(-d.y,d.x);vec3 b=proj(a);float z=(.0085+.004*r)*clamp(b.z,.5,1.7)*(1.-.12*uN);
  float flap=sin(uT*(13.+7.*r)+r*50.);
  vec2 l=e==0?vec2(1.,0.):e==1?vec2(-.35+.3*flap,side*(.55+.6*abs(flap))):vec2(-.95,side*-.1);
  if(uWet>.5){float wag=.4*sin(uT*(7.+6.*length(v))+r*50.);l=side>0.?(e==0?vec2(1.25,0.):vec2(-.75,(e==1?.52:-.52)+wag*.3)):(e==0?vec2(-.35,wag*.2):vec2(-1.45,(e==1?.5:-.5)+wag));z*=1.04;}
  vec2 w=b.xy+(d*l.x+q*l.y)*z;vn=toNdc(w);gl_Position=vec4(vn,gone()?2.:-clamp(a.z,-2.,2.)*.4,1);
  float haze=clamp(.5-a.z*.9,0.,1.),S=clamp(s,0.,1.4);
  vec3 day=mix(mix(vec3(.075,.04,.11),vec3(.36,.16,.25),haze*.6),vec3(1.,.68,.42),min(S,1.3)*.72);
  vec3 fish=mix(mix(vec3(.62,.80,.80),vec3(.20,.42,.50),haze*.85),vec3(1.,.80,.46),smoothstep(.12,1.,S))*(.72+.5*r);
  vec3 ngt=mix(vec3(.10,.42,.75),mix(vec3(.35,1.,.92),vec3(1.,.55,.95),smoothstep(.65,1.,S)),clamp(S*1.2,0.,1.))*(.55+.45*r);
  c=vec4(mix(uWet>.5?fish:day,ngt,uN),1.);
}`, VIEW + `in vec4 c;in vec2 vn;uniform float uWet;out vec4 o;void main(){if(uWet>.5&&vn.y>glass(vn.x*uA))discard;o=vec4(c.rgb*(uWet>.5?vig(vn):1.),1);}`);
const glow = prog(VIEW + PROJ + `out vec3 c;uniform float uH;
void main(){vec3 b=proj(a);vn=toNdc(b.xy);gl_Position=vec4(vn,gone()?2.:0.,1);gl_PointSize=uH*.034*uS*b.z;c=mix(vec3(.05,.35,.75),mix(vec3(.1,.9,.8),vec3(.9,.25,.85),smoothstep(.65,1.,s)),clamp(s*1.2,0.,1.))*uN*.05;}`,
  VIEW + `in vec3 c;in vec2 vn;uniform float uWet;out vec4 o;void main(){if(uWet>.5&&vn.y>glass(vn.x*uA))discard;float d=length(gl_PointCoord-.5)*2.;float f=max(0.,1.-d);o=vec4(c*f*f,1);}`);

const scene = prog(FULL, VIEW + NOISE + `
in vec2 n;out vec4 o;uniform sampler2D uI;uniform float uHit,uHitX,uDawn;
vec3 sea(vec2 p,float L){
  float d=max(0.,W-p.y),x=p.x;
  vec3 c=mix(mix(vec3(.50,.55,.50),vec3(.50,.58,.62),uDawn),vec3(.06,.36,.44),smoothstep(0.,.34,d));c=mix(c,vec3(.018,.12,.21),smoothstep(.2,1.35,d));
  vec3 nt=mix(vec3(.03,.15,.25),vec3(.006,.022,.06),smoothstep(0.,1.1,d));c=mix(c,nt,uN);
  float an=(x+.62*(1.-uN)-1.18*uN)/(d+1.1);float ray=ns(vec2(an*8.+uT*.12,uT*.07))*ns(vec2(an*21.-uT*.17,3.+uT*.05));
  c+=ray*ray*exp(-d*1.15)*mix(vec3(1.05,.86,.55),vec3(.12,.36,.50),uN)*1.25;
  float fl=1.40+.10*sin(x*1.3+1.)+.05*ns(vec2(x*5.,2.)),far=1.27+.12*fbm(vec2(x*1.6+4.,3.));
  c=mix(c,mix(vec3(.03,.17,.25),vec3(.006,.026,.055),uN),smoothstep(-.01,.012,d-far)*.8);
  for(int i=0;i<11;i++){float f=float(i),x0=(f-5.)*.37+.2*sin(f*7.3),ht=.35+.45*h(vec2(f,3.)),up=(1.44-d)/ht;if(up<0.||up>1.)continue;
    float sx=x0+.09*up*up*sin(uT*.7+f+up*2.2)+.025*sin(up*9.+f),lf=.012+.017*abs(sin(up*19.+f*2.))*(1.-up*.7);
    c=mix(c,mix(mix(vec3(.03,.16,.17),vec3(.10,.30,.22),up),vec3(.008,.05,.07),uN),smoothstep(lf,lf*.55,abs(x-sx))*.9);}
  float cs=pow(1.-abs(ns(vec2(x*7.+uT*.3,d*16.-uT*.2))+ns(vec2(x*9.-uT*.26,d*19.))-1.),7.);
  vec3 sand=mix(mix(vec3(.30,.36,.31),vec3(.10,.20,.23),smoothstep(0.,.3,d-fl)),vec3(.02,.06,.10),uN)*(.86+.2*ns(p*70.))+cs*mix(vec3(.30,.28,.16),vec3(.02,.09,.11),uN);
  c=mix(c,sand,smoothstep(-.006,.012,d-fl));
  vec2 g=vec2(x*9.+.4*sin(uT*.2),d*9.-uT*.09);vec2 id=floor(g);float r=h(id);c+=smoothstep(.09,.0,length(fract(g)-vec2(h(id+2.),h(id+5.))*.6-.2))*step(.8,r)*.16*mix(vec3(1.,.95,.8),vec3(.3,.8,.9),uN);
  float s=ns(vec2(x*6./(d+.12)*.3+uT*.5,uT*.9+d*40.));c+=exp(-d*17.)*s*mix(vec3(.75,.56,.36),vec3(.08,.26,.32),uN);
  float b=length(vec2(x-uHitX,(d-.02)*.75));c+=exp(-uHit*1.1)*.7*smoothstep(.5,.9,ns(vec2(x*42.,d*42.+uHit*22.)))*exp(-b*b*9.)*mix(vec3(1.,.95,.85),vec3(.4,.8,.9),uN);
  return c;
}
void main(){
  vec3 c;float L=glass(n.x*uA),x=n.x*uA/uS;
  float ax=abs(x-uHitX),wave=uHit*.55,lift=.035*sin((ax-wave)*26.)*exp(-pow((ax-wave)*4.,2.))*exp(-uHit*.7)*uUn;L+=lift*uS;
  if(n.y<L){c=sea(toWorld(n),L);c+=exp(-(L-n.y)*150.)*mix(vec3(.75,.62,.48),vec3(.16,.42,.50),uN);}
  else if(n.y<uWs){
    vec2 p=toWorld(n);float d=W-p.y,far=1./(d+.045);vec2 g=vec2(p.x*far*.5,far);
    float a=ns(vec2(g.x*5.+uT*.25,g.y*2.6-uT*.7))-.5,b=ns(vec2(g.x*13.-uT*.3,g.y*6.+uT*1.1))-.5;vec2 w=vec2(a*.022+b*.012,a*.05+b*.03)*(.25+d*3.2);
    float rd=length(vec2(p.x-uHitX,(d-.03)*3.6)),ring=sin((rd-wave)*38.)*exp(-pow((rd-wave)*3.4,2.))*exp(-uHit*.45);w+=vec2(.022,.05)*ring;
    vec2 m=toNdc(vec2(p.x+w.x,W+d*1.02+max(-d,w.y)));c=texture(uI,m*.5+.5).rgb;
    c*=mix(vec3(.80,.74,.82),vec3(.62,.75,.86),uN)*(1.-.45*smoothstep(0.,.55,d));c+=(ring*.16+max(0.,a*b)*.35)*mix(vec3(1.,.6,.4),vec3(.2,.5,.6),uN);
    c+=.10*exp(-d*70.)*mix(vec3(1.,.7,.5),vec3(.2,.45,.55),uN);
  } else c=texture(uI,n*.5+.5).rgb;
  c*=vig(n);c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.018;o=vec4(c,1);
}`);

const vao = gl.createVertexArray(), empty = gl.createVertexArray(), glowVao = gl.createVertexArray(), feed = [P, V, shade];
const bufs = feed.map(a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.byteLength, gl.DYNAMIC_DRAW); return b; });
for (const [vo, div] of [[vao, 1], [glowVao, 0]]) { gl.bindVertexArray(vo); bufs.forEach((b, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, k < 2 ? 3 : 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(k, div); }); }
let tex, fb, msFb, rb, db, cw = 0, ch = 0, sharp = 2;
function resize() {
  const dpr = min(devicePixelRatio || 1, sharp), w = max(2, floor(innerWidth * dpr)), h = max(2, floor(innerHeight * dpr)); if (w === cw && h === ch) return; cw = cv.width = w; ch = cv.height = h;
  if (tex) { gl.deleteTexture(tex); gl.deleteRenderbuffer(rb); gl.deleteRenderbuffer(db); gl.deleteFramebuffer(fb); gl.deleteFramebuffer(msFb); }
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const n = min(4, gl.getParameter(gl.MAX_SAMPLES)); msFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msFb);
  rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
}
const viewS = () => min(1, innerWidth / innerHeight / 1.3), viewU = () => { const k = clamp(under * 1.03 - .015, 0, 1); return k * k * (3 - 2 * k); }, waterline = () => W + .98 * viewU();
let look = {};
function use(o, extra) { gl.useProgram(o.p); const all = { ...look, ...extra }; for (const k in all) if (o.u[k]) gl.uniform1f(o.u[k], all[k]); }
function crowd(wetPass, night) {
  if (night > .01) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(glowVao); use(glow, { uWet: wetPass, uH: ch }); gl.drawArrays(gl.POINTS, 0, N); gl.disable(gl.BLEND); }
  gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); use(birds, { uWet: wetPass }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, N); gl.disable(gl.DEPTH_TEST);
}
function draw() {
  resize(); const t = tod % SKY, night = smooth(25, 33, t) * (1 - smooth(45.5, 53, t));
  look = { uA: cw / ch, uS: viewS(), uT: T % 3600, uWs: waterline(), uUn: viewU(), uN: night, uSun: t < 39 ? .02 - .62 * smooth(0, 31, t) : -.72 + .74 * smooth(44, 60, t), uDawn: smooth(38, 40, t) * (1 - smooth(SKY - 5, SKY, t)) };
  feed.forEach((a, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); });
  gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, msFb); gl.bindVertexArray(empty); use(sky); gl.drawArrays(gl.TRIANGLES, 0, 3); if (wetCount < N) crowd(0, night);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(empty); use(scene, { uHit: min(hit, 60), uHitX: hitX }); gl.drawArrays(gl.TRIANGLES, 0, 3); if (wetCount) crowd(1, night);
}

// ---------- the ring of icons: each one is its shape, drawn by the same code ----------
const ring = document.getElementById('ring'), nameEl = document.getElementById('name'), playB = document.getElementById('play'), icons = [];
let hover = -1, uiFor = 5.5;
const ICON = 1500, ip = new Float32Array(ICON * 3);
function drawIcon(n, t) {
  const S = SHAPES[n], c = icons[n].firstChild, g = c.getContext('2d'); build(S); prep(S, t, S.dive ? .5 : -1); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  if (S.dive) for (let k = 0; k <= SL; k++) slice.set([.75 - k / SL * LEN, -.12 * pow(k / SL - .45, 2) * 4, 1, 0], k * 4);
  for (let i = 0; i < ICON; i++) { at(S, i, t); const x = T3[0], y = T3[1]; ip[i * 3] = x; ip[i * 3 + 1] = y; ip[i * 3 + 2] = S.shade[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const b = S.box ||= [(x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0) * 1.06], w = c.width, k = w * .76 / b[2], z = w / 58; g.clearRect(0, 0, w, w);
  for (const [lo, hi, col] of [[-9, .45, '#ffc98f'], [.45, 9, '#fff6e6']]) { g.fillStyle = col; for (let i = 0; i < ICON; i++) { const s = ip[i * 3 + 2]; if (s >= lo && s < hi) g.fillRect(w / 2 + (ip[i * 3] - b[0]) * k - z / 2, w / 2 - (ip[i * 3 + 1] - b[1]) * k - z / 2, z, z); } }
}
SHAPES.forEach((S, n) => { const b = document.createElement('button'), c = document.createElement('canvas'); b.type = 'button'; b.setAttribute('aria-label', S.name); b.setAttribute('aria-pressed', 'false'); c.width = c.height = 116; b.append(c); ring.append(b); icons.push(b);
  b.onclick = () => { pick(n); wake(); }; b.onpointerenter = () => { hover = n; showState(); }; b.onpointerleave = () => { hover = -1; showState(); drawIcon(n, S.icon ?? 1.2); }; b.onfocus = () => { if (b.matches(':focus-visible')) { hover = n; wake(); showState(); } }; b.onblur = () => { if (hover === n) hover = -1; showState(); }; });
function layout() { // up the left side, across the top and down the right, with the play button in the gap at the bottom
  const w = innerWidth, h = innerHeight, top = 58, gap = min(210, w * .4), n = icons.length; let size = 64, pts;
  for (;; size--) { const x0 = size / 2 + 6, x1 = w - x0, y0 = top + size / 2 + 2, y1 = h - size / 2 - 8, s = size * 1.05, bot = max(0, floor((w / 2 - gap / 2 - size - x0) / s) + 1), side = max(0, floor((y1 - y0) / s) - 1), across = floor((x1 - x0) / s) + 1; if ((bot + side) * 2 + across < n && size > 22) continue;
    const L = [w / 2 - gap / 2 - size / 2 - x0, y1 - y0, x1 - x0], tot = L[0] * 2 + L[1] * 2 + L[2]; let b = min(bot, round(n * L[0] / tot)), v = min(side, round(n * L[1] / tot) - 1), c = n - 2 * (b + v); while (c > across) { if (v < side) v++; else b++; c -= 2; }
    pts = []; for (let i = b; i-- > 0;) pts.push([x0 + (b > 1 ? L[0] * i / (b - 1) : 0), y1]); for (let i = 1; i <= v; i++) pts.push([x0, y1 + (y0 - y1) * i / (v + 1)]); const m = pts.map(p => [w - p[0], p[1]]).reverse(); for (let i = 0; i < c; i++) pts.push([x0 + (x1 - x0) * (c > 1 ? i / (c - 1) : .5), y0]); pts.push(...m); break; }
  TOUR.forEach((s, i) => { const e = icons[s].style; e.width = e.height = size + 'px'; e.left = pts[i][0] - size / 2 + 'px'; e.top = pts[i][1] - size / 2 + 'px'; });
}
TOUR.forEach(n => ring.append(icons[n])); // tab order follows the ring
function showState() { if (!icons.length) return; icons.forEach((b, n) => b.setAttribute('aria-pressed', String(cur === n + 1))); const s = hover >= 0 ? SHAPES[hover].name : cur ? SHAPES[cur - 1].name : ''; if (nameEl.textContent !== s) nameEl.textContent = s; const l = touring ? 'Pause the show' : 'Play through every shape'; if (playB.getAttribute('aria-label') !== l) { playB.setAttribute('aria-label', l); playB.title = l; playB.innerHTML = touring ? '<svg viewBox="0 0 24 24"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M6 3l16 9-16 9z"/></svg>'; } }
playB.onclick = () => { touring = !touring; idle = 0; if (touring) { if (!cur) st = 99; } else if (cur && !SHAPES[cur - 1].dive) set(0, sea); showState(); wake(); };
function wake() { uiFor = TUNE.uiHide; idle = 0; document.body.classList.add('ui'); }
addEventListener('pointermove', e => { wake(); if (e.target !== cv) { pointer = null; return; } const s = viewS(); pointer = [(e.clientX / innerWidth * 2 - 1) * innerWidth / innerHeight / s, W + (1 - e.clientY / innerHeight * 2 - waterline()) / s, 0]; });
addEventListener('pointerdown', wake); addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') pointer = null; }); addEventListener('blur', () => pointer = null); document.documentElement.addEventListener('pointerleave', () => pointer = null);
addEventListener('keydown', e => { wake(); if (e.key === ' ' && !/^(BUTTON|A)$/.test(e.target.tagName)) { e.preventDefault(); playB.click(); } }); addEventListener('resize', layout);

for (let i = 0; i < N; i++) { flockAt(i, 0); P.set(T3, i * 3); }
layout(); showState();
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__mu = { hold: false, run(s) { this.hold = true; for (let i = 0; i < s * 60; i++) step(1 / 60); draw(); }, show(id, s = 5) { pick(byId[id]); this.run(s); }, state: () => ({ cur: cur ? SHAPES[cur - 1].id : null, st, sea, under, wetCount, touring, tour, tod: tod % SKY }) };
let prev = 0, iconN = 0, slow = 0;
if (gl) requestAnimationFrame(function frame(now) {
  const real = prev ? (now - prev) / 1000 : 0; prev = now;
  if (!window.__mu?.hold) { let dt = min(.05, real); while (dt > 1e-4) { const d = min(dt, 1 / 50); step(d); dt -= d; } }
  slow = real < .2 ? slow * .98 + (real > .03 ? .02 : 0) : slow; if (slow > .6 && sharp > .75) { sharp = max(.75, min(sharp, devicePixelRatio || 1) - .25); slow = 0; } // fewer pixels on a machine that can't keep up
  const busy = document.activeElement !== document.body && document.activeElement?.matches?.(':focus-visible'); if (!busy && hover < 0 && (uiFor -= real) < 0) document.body.classList.remove('ui');
  draw(); if (iconN < TOUR.length) { const n = TOUR[iconN++]; drawIcon(n, SHAPES[n].icon ?? 1.2); } else if (hover >= 0) drawIcon(hover, T); 
  requestAnimationFrame(frame);
});
