// Lake chart. The route, coast mesh and collision tests use the same units.
export const scale = 3,
  WW = 3600 * scale,
  S0 = 2680 * scale,
  WH = S0 + 124 * scale,
  RAMP = WW / 2;
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const wob = (u, a, b, c) => {
  const v = u / scale;
  return scale * (Math.sin(v * 0.0031 + a) * 38 + Math.sin(v * 0.0083 + b) * 17 + Math.sin(v * 0.021 + c) * 6);
};
export const shoreS = (x) => S0 + wob(x, 1.2, 0.4, 2) * Math.min(1, Math.abs(x - RAMP) / (420 * scale)) ** 2;
export const shoreN = (x) => 120 * scale + wob(x, 2.1, 1.4, 0.3);
export const shoreW = (y) => 120 * scale + wob(y, 0.7, 2.7, 1.1);
export const shoreE = (y) => WW - 120 * scale + wob(y, 4.1, 0.2, 2.2);
export const ISLANDS = [
  [900, 720, 170, 120],
  [2620, 540, 210, 140],
  [1720, 1100, 120, 90],
  [3000, 1500, 180, 130],
  [640, 1720, 150, 170],
  [1380, 1960, 95, 70],
  [2420, 2030, 140, 100],
].map(([x, y, rx, ry], i) => ({
  x: x * scale,
  y: y * scale,
  rx: rx * scale,
  ry: ry * scale,
  a: hash(i) * 6,
  b: hash(i + 9) * 6,
  c: hash(i + 17) * 6,
  i,
}));
export const isR = (s, th) =>
  1 + 0.14 * Math.sin(th * 3 + s.a) + 0.08 * Math.sin(th * 5 + s.b) + 0.05 * Math.sin(th * 9 + s.c);
export const JETTY = { x: RAMP + 520 * scale, stem: [10, 220], head: [46, 26] };
export const jettyY = () => shoreS(JETTY.x) + 16;

// Profile stations from square transom to pointed bow. The renderer and
// clearance calculations share the overall deck dimensions.
export const hulls = {
  sail: { length: 44 * scale, beam: 17 * scale },
  launch: { length: 51 * scale, beam: 21 * scale },
};
export function fleet() {
  const boats = [
    [1800, 1640, 448, 198, 0.7, 0.05],
    [2850, 2220, 229, 158, 2.6, -0.07],
    [900, 1300, 220, 280, 4.4, 0.06],
    [1610, 2340, 166, 71, 0.67, 0.103],
    [2110, 1040, 164, 120, 1.1, -0.07],
    [1250, 377, 262, 117, 2.9, 0.09],
  ].map(([cx, cy, rx, ry, u, w], i) => {
    const b = {
      cx: cx * scale,
      cy: cy * scale,
      rx: rx * scale,
      ry: ry * scale,
      u,
      w,
      i,
      wake: [],
      d: 0,
      kind: 'launch',
    };
    b.x = b.cx + Math.cos(u) * b.rx;
    b.y = b.cy + Math.sin(u) * b.ry;
    b.a = Math.atan2(w * b.ry * Math.cos(u), -w * b.rx * Math.sin(u));
    return b;
  });
  const sails = [
    [1905, 2480, -0.34],
    [1120, 2150, 0.55],
    [3120, 2060, 0.25],
    [2060, 1300, -0.7],
    [680, 810, -0.39],
    [2730, 850, 0.47],
    [1550, 580, -0.21],
    [538, 2280, 0.05],
  ].map(([x, y, a], i) => ({
    x:x*scale, y:y*scale, a, k:i%2, ph:2*i, kind:'sail', wake:[], d:0,
    cx:x*scale-120*Math.sin(a), cy:y*scale+120*Math.cos(a),
    rx:120, ry:120, u:a-Math.PI/2, w:.099
  }));
  return { boats, sails };
}
// Nearest point on an oriented centreline, with a rounded stern and bow.
export function clearance(x, y, b) {
  const { length, beam } = hulls[b.kind];
  const ax = Math.cos(b.a),
    ay = Math.sin(b.a),
    half = (length - beam) / 2;
  const along = Math.max(-half, Math.min(half, (x - b.x) * ax + (y - b.y) * ay));
  const dx = x - b.x - along * ax,
    dy = y - b.y - along * ay,
    d = Math.hypot(dx, dy);
  return { gap: d - beam / 2, nx: d > 1e-6 ? dx / d : -ay, ny: d > 1e-6 ? dy / d : ax };
}
export const bankAngle = (s) => {
  const skid = -s.vx * Math.sin(s.a) + s.vy * Math.cos(s.a);
  const speed = Math.min(1, Math.hypot(s.vx, s.vy) / 190);
  return Math.max(-0.55, Math.min(0.55, (s.lean || 0) * speed * 0.43 - skid * 0.007));
};

// Check closest approach in relative motion. Steer past the player's
// stern or slip sideways before the skis reach each other's turning circle.
export function yieldCourse(p, f, heading, want) {
  const dx = f.x - p.x,
    dy = f.y - p.y,
    range = Math.hypot(dx, dy);
  if (range > 390) return { heading, want };
  const vx = f.vx - p.vx,
    vy = f.vy - p.vy;
  const soon = Math.max(0, Math.min(1.18, -(dx * vx + dy * vy) / (vx * vx + vy * vy + 1)));
  const clearance = Math.hypot(dx + soon * vx, dy + soon * vy);
  if (clearance >= 120 && range >= 129) return { heading, want };
  const turn = Math.sign(dx * vy - dy * vx) || 1;
  const away = Math.atan2(dy, dx);
  const chase = dx * p.vx + dy * p.vy > range * 65;
  const retreat = dx * f.vx + dy * f.vy > range * 30;
  const arc = away + turn * (chase && retreat ? 0.23 : Math.min(1.36, range / 146));
  const weight = Math.min(1, Math.max((129 - range) / 35, (120 - clearance) / 49));
  const delta = arc - heading;
  heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * weight;
  const approaching = dx * f.vx + dy * f.vy < 0;
  return {
    heading,
    want: approaching ? Math.min(want, Math.max(22, range - 81)) : Math.max(want, chase ? 282 : 175),
  };
}
// At very short notice (e.g. player reverses across a wake), deflect
// only the companion. Reserve enough space for both rotating hulls.
export function keepClear(p, f, blocked) {
  const dx = f.x - p.x,
    dy = f.y - p.y,
    d = Math.hypot(dx, dy);
  if (d >= 58) return;
  const a = d ? Math.atan2(dy, dx) : p.a + Math.PI / 2;
  for (let i = 0; i <= 32; i++) {
    const angle = a + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 16;
    const nx = Math.cos(angle),
      ny = Math.sin(angle),
      x = p.x + 58 * nx,
      y = p.y + 58 * ny;
    if (blocked(x, y, 19)) continue;
    f.x = x;
    f.y = y;
    const closing = (p.vx - f.vx) * nx + (p.vy - f.vy) * ny;
    if (closing > 0) {
      f.vx += nx * (closing + 12);
      f.vy += ny * (closing + 12);
    }
    return;
  }
}

// Hull trails feed the displaced water surface and the ski suspension.
export function crest(w, launch){
  const sail=launch==='sail';
  const height=(sail?1.7:launch?6.4:4.6)*Math.min(1,w.sp/(sail?14:launch?62:185))*Math.min(1,w.age*3.3)*Math.exp(-w.age*.49);
  const speed=sail?5:16;
  return {height,spread:(sail?17:launch?21:5)+w.age*speed,width:6+w.age*2,speed};
}
export function wakeAt(s, sources) {
  let height=0,lift=0;
  for (const boat of sources) for(const w of boat.wake){
    if(w.age<(s===boat?1.5:.18))continue;
    const dx=s.x-w.x,dy=s.y-w.y;
    if(Math.abs(dx)>152||Math.abs(dy)>152||Math.abs(dx*w.ny-dy*w.nx)>(boat.kind?8:4))continue;
    const {height:h,spread,width,speed}=crest(w,boat.kind),side=dx*w.nx+dy*w.ny;
    const u=Math.abs(Math.abs(side)-spread)/width;
    if(u>=1)continue;
    const y=h*(1-u*u)*(1-u*u);
    height=Math.max(height,y);
    const crossing=Math.abs((s.vx*w.nx+s.vy*w.ny)*Math.sign(side)-speed);
    if(u<.47 && crossing>55)lift=Math.max(lift,Math.sqrt(2*460*y)*Math.min(2.45,crossing/84));
  }
  return {height,lift};
}
