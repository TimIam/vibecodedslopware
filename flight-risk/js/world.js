// Builds Gull Key in three.js: terrain, sea, sky, trees, town, airfield, lighthouse, clouds,
// plus the per-test props (rings, balloons, targets, thermals) and the four craft.
import * as T from '../three.module.js';
import { SIZE, HALF, terrain, fbm, smooth, BUILDINGS, RUNWAY, TOWN, LIGHTHOUSE, ground } from './terrain.js';

const rand = (() => { let s = 12345; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })();
export const SKY_TOP = new T.Color('#2f7fd6'), SKY_HORIZON = new T.Color('#cfe7f5');

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  return t;
}

export function buildWorld(renderer) {
  const scene = new T.Scene();
  scene.fog = new T.Fog(SKY_HORIZON, 900, 4200);

  // Sky dome: vertical gradient with a warm glow toward the sun.
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY_TOP }, hor: { value: SKY_HORIZON }, sun: { value: new T.Vector3(.45, .6, -.65).normalize() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sun; varying vec3 vD;
      void main(){ float h = clamp(vD.y, -.2, 1.); vec3 c = mix(hor, top, pow(max(h,0.), .55));
      float s = max(dot(vD, sun), 0.); c += vec3(1., .9, .7) * (pow(s, 600.) * 1.5 + pow(s, 12.) * .18);
      if (h < 0.) c = mix(hor, vec3(.55,.7,.8), -h*3.);
      gl_FragColor = vec4(c, 1.); }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(5200, 32, 16), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);

  const hemi = new T.HemisphereLight('#dff1ff', '#5d7a3a', 1.1);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#fff3dc', 2.4);
  sun.position.set(450, 600, -650);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 2000 });
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .6;
  scene.add(sun, sun.target);

  scene.add(makeTerrain());
  scene.add(makeSea());
  scene.add(makeTrees());
  scene.add(makeTown());
  scene.add(makeAirfield());
  scene.add(makeLighthouse());
  const clouds = makeClouds();
  scene.add(clouds);

  return { scene, sun, sky, clouds };
}

function makeTerrain() {
  const N = 320, step = SIZE / N;
  const g = new T.PlaneGeometry(SIZE, SIZE, N, N);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new T.Color();
  const sand = new T.Color('#e8d7a6'), grass = new T.Color('#7fb24a'), lush = new T.Color('#4f8f3a'),
    dry = new T.Color('#b7b065'), rock = new T.Color('#8b8279'), snow = new T.Color('#f4f6f8'), seabed = new T.Color('#3f8fa0');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrain(x, z);
    pos.setY(i, h);
    const dx = terrain(x + 4, z) - terrain(x - 4, z), dz = terrain(x, z + 4) - terrain(x, z - 4);
    const slope = Math.hypot(dx, dz) / 8;
    const n = fbm(x / 90, z / 90, 3);
    if (h < -1) c.copy(seabed).lerp(sand, smooth(-30, -1, h));
    else if (h < 4 + n * 4) c.copy(sand);
    else {
      c.copy(grass).lerp(lush, smooth(.45, .62, n)).lerp(dry, smooth(.6, .75, fbm(x / 300 + 9, z / 300, 2)) * .6);
      c.lerp(rock, smooth(.45, .9, slope) * .85 + smooth(330, 480, h) * .7);
      c.lerp(snow, smooth(520, 590, h + n * 30));
    }
    c.offsetHSL(0, 0, (n - .5) * .06);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.computeVertexNormals();
  void step;
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

function makeSea() {
  const g = new T.PlaneGeometry(SIZE * 3, SIZE * 3, 1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new T.Mesh(g, new T.MeshPhongMaterial({ color: '#1874a8', specular: '#9fd8ff', shininess: 40, transparent: true, opacity: .86 }));
  m.position.y = .2;
  m.receiveShadow = true;
  return m;
}

function makeTrees() {
  const grp = new T.Group();
  const spots = [];
  for (let i = 0; i < 26000 && spots.length < 5200; i++) {
    const x = (rand() - .5) * SIZE * .8, z = (rand() - .5) * SIZE * .7;
    const h = terrain(x, z);
    if (h < 6 || h > 430) continue;
    const [gh, kind] = ground(x, z);
    if (kind !== 'land' || Math.abs(gh - h) > .1) continue;
    // Clumps: noise decides where woods grow.
    if (fbm(x / 160 + 3, z / 160 - 7, 3) < .52) continue;
    const sl = Math.hypot(terrain(x + 3, z) - terrain(x - 3, z), terrain(x, z + 3) - terrain(x, z - 3)) / 6;
    if (sl > .7) continue;
    // Keep the runway approach, town and landing targets clear.
    if (Math.abs(x - RUNWAY.x) < RUNWAY.len / 2 + 300 && Math.abs(z - RUNWAY.z) < 140) continue;
    if (Math.abs(x - TOWN.x) < TOWN.w / 2 + 60 && Math.abs(z - TOWN.z) < TOWN.l / 2 + 60) continue;
    if (isFlat(x, z)) continue;
    spots.push([x, h, z, .7 + rand() * .7]);
  }
  const crown = new T.ConeGeometry(3.2, 9, 7); crown.translate(0, 7.5, 0);
  const trunk = new T.CylinderGeometry(.45, .6, 3.5, 5); trunk.translate(0, 1.75, 0);
  const a = new T.InstancedMesh(crown, new T.MeshLambertMaterial({ color: '#ffffff' }), spots.length);
  const b = new T.InstancedMesh(trunk, new T.MeshLambertMaterial({ color: '#6b4a2f' }), spots.length);
  const mtx = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3(), col = new T.Color();
  spots.forEach(([x, y, z, k], i) => {
    q.setFromAxisAngle(new T.Vector3(0, 1, 0), rand() * 6);
    s.set(k, k * (.85 + rand() * .4), k);
    mtx.compose(p.set(x, y - .3, z), q, s);
    a.setMatrixAt(i, mtx); b.setMatrixAt(i, mtx);
    col.setHSL(.27 + rand() * .07, .45 + rand() * .2, .22 + rand() * .1);
    a.setColorAt(i, col);
  });
  a.castShadow = true;
  grp.add(a, b);
  return grp;
}

const flatSpots = [];
export function markFlat(x, z, r) { flatSpots.push([x, z, r]); }
const isFlat = (x, z) => flatSpots.some(([fx, fz, r]) => Math.hypot(x - fx, z - fz) < r + 25);

const windowTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5a7d98';
  for (let y = 8; y < h; y += 22) for (let x = 6; x < w; x += 20) g.fillRect(x, y, 10, 11);
}, true);

function makeTown() {
  const grp = new T.Group();
  const palette = ['#f4ede1', '#f1c9a5', '#e7e1f0', '#cfe3df', '#f6dc9c', '#e9b8a8', '#ffffff'];
  for (const [x, z, w, d, ht, base] of BUILDINGS) {
    const geo = new T.BoxGeometry(w, ht, d);
    // Scale UVs so windows keep a constant size.
    const uv = geo.attributes.uv, n = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > .5 ? d : w;
      if (Math.abs(n.getY(i)) > .5) uv.setXY(i, 0, 0);
      else uv.setXY(i, uv.getX(i) * side / 9, uv.getY(i) * ht / 9);
    }
    const mat = new T.MeshLambertMaterial({ color: palette[Math.floor(rand() * palette.length)], map: windowTex });
    const m = new T.Mesh(geo, mat);
    m.position.set(x, base + ht / 2, z);
    m.castShadow = m.receiveShadow = true;
    grp.add(m);
    const roof = new T.Mesh(new T.BoxGeometry(w + .6, .8, d + .6), new T.MeshLambertMaterial({ color: rand() < .5 ? '#7d6a5c' : '#5d6b73' }));
    roof.position.set(x, base + ht + .4, z);
    roof.receiveShadow = true;
    grp.add(roof);
  }
  // Harbour quay.
  const quay = new T.Mesh(new T.BoxGeometry(TOWN.w, 3, 20), new T.MeshLambertMaterial({ color: '#b9b3a6' }));
  quay.position.set(TOWN.x, TOWN.h - 1, TOWN.z + TOWN.l / 2 + 4);
  grp.add(quay);
  return grp;
}

function makeAirfield() {
  const grp = new T.Group();
  const tex = canvasTex(1024, 64, (g, w, h) => {
    g.fillStyle = '#3d4044'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2';
    for (let x = 90; x < w - 90; x += 36) g.fillRect(x, h / 2 - 1.5, 18, 3);
    for (const e of [8, w - 28]) for (let y = 6; y < h - 6; y += 7) g.fillRect(e, y, 20, 4);
    // Touchdown zone markers (the aim points, 130 m from each end).
    for (const e of [130 / 900 * w, w - 130 / 900 * w]) { g.fillRect(e - 14, 12, 28, 10); g.fillRect(e - 14, h - 22, 28, 10); }
    g.font = 'bold 26px sans-serif'; g.save(); g.translate(64, h / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillText('09', 0, 9); g.restore();
    g.save(); g.translate(w - 64, h / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('27', 0, 9); g.restore();
  });
  const rw = new T.Mesh(new T.PlaneGeometry(RUNWAY.len, RUNWAY.w), new T.MeshLambertMaterial({ map: tex }));
  rw.rotation.x = -Math.PI / 2;
  rw.position.set(RUNWAY.x, RUNWAY.h + .12, RUNWAY.z);
  rw.receiveShadow = true;
  grp.add(rw);
  // Windsock on the field.
  grp.add(windsock(RUNWAY.x - 120, RUNWAY.z + 45, RUNWAY.h));
  // Hangar roof sign.
  const sign = canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = '#f26a1b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold 52px sans-serif'; g.textAlign = 'center';
    g.fillText('FLIGHT RISK ACADEMY', w / 2, 66);
  });
  const s = new T.Mesh(new T.PlaneGeometry(56, 10.5), new T.MeshBasicMaterial({ map: sign }));
  s.position.set(RUNWAY.x - 220, RUNWAY.h + 10, RUNWAY.z - 66 + 17.2);
  grp.add(s);
  return grp;
}

export function windsock(x, z, y) {
  const g = new T.Group();
  const pole = new T.Mesh(new T.CylinderGeometry(.15, .15, 8), new T.MeshLambertMaterial({ color: '#ddd' }));
  pole.position.y = 4;
  const sock = new T.Mesh(new T.ConeGeometry(.9, 4.5, 10, 1, true), new T.MeshLambertMaterial({ color: '#ff5a1f', side: T.DoubleSide }));
  sock.rotation.z = Math.PI / 2; sock.position.set(2.2, 7.6, 0);
  g.add(pole, sock);
  g.position.set(x, y, z);
  g.userData.sock = sock;
  return g;
}

function makeLighthouse() {
  const g = new T.Group();
  const stripes = canvasTex(32, 128, (c, w, h) => {
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#d8262b' : '#fafafa'; c.fillRect(0, i * h / 6, w, h / 6); }
  });
  const base = ground(LIGHTHOUSE.x + 20, LIGHTHOUSE.z)[0];
  const ht = LIGHTHOUSE.top - base;
  const tower = new T.Mesh(new T.CylinderGeometry(LIGHTHOUSE.r * .75, LIGHTHOUSE.r, ht - 2, 20), new T.MeshLambertMaterial({ map: stripes }));
  tower.position.set(LIGHTHOUSE.x, base + (ht - 2) / 2, LIGHTHOUSE.z);
  tower.castShadow = true;
  const deck = new T.Mesh(new T.CylinderGeometry(LIGHTHOUSE.r, LIGHTHOUSE.r, 2, 20), new T.MeshLambertMaterial({ color: '#33363a' }));
  deck.position.set(LIGHTHOUSE.x, LIGHTHOUSE.top - 1, LIGHTHOUSE.z);
  const lamp = new T.Mesh(new T.CylinderGeometry(2, 2, 3, 10), new T.MeshBasicMaterial({ color: '#fff7b0' }));
  lamp.position.set(LIGHTHOUSE.x + 5, LIGHTHOUSE.top + 1.5, LIGHTHOUSE.z + 5);
  g.add(tower, deck, lamp);
  return g;
}

function makeClouds() {
  const g = new T.Group();
  const geo = new T.IcosahedronGeometry(1, 2);
  const mat = new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa6b8', emissiveIntensity: .35, transparent: true, opacity: .92 });
  const n = 70, puffs = 7;
  const inst = new T.InstancedMesh(geo, mat, n * puffs);
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const cx = (rand() - .5) * SIZE * 1.3, cz = (rand() - .5) * SIZE * 1.3, cy = 650 + rand() * 450;
    const size = 40 + rand() * 70;
    for (let j = 0; j < puffs; j++) {
      const r = size * (.45 + rand() * .55);
      s.set(r * 1.3, r * .7, r);
      p.set(cx + (rand() - .5) * size * 2.4, cy + (rand() - .3) * size * .5, cz + (rand() - .5) * size * 1.4);
      m.compose(p, q, s);
      inst.setMatrixAt(k++, m);
    }
  }
  g.add(inst);
  return g;
}

// ── Per-test props ─────────────────────────────────────────────

const targetTex = canvasTex(256, 256, (g, w) => {
  const cols = ['#ffffff', '#e8342b', '#ffffff', '#e8342b', '#ffd21f'];
  cols.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, w / 2, w / 2 * (1 - i * .2), 0, 7); g.fill(); });
  g.strokeStyle = '#222'; g.lineWidth = 3;
  g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, 7); g.stroke();
});

export function makeProps(run) {
  const g = new T.Group();
  const rings = run.rings.map((r, i) => {
    let mesh;
    if (r.kind === 'balloon') {
      mesh = new T.Group();
      const hue = [0, .08, .15, .55, .75, .9][i % 6];
      const ball = new T.Mesh(new T.SphereGeometry(r.r * .8, 18, 14), new T.MeshPhongMaterial({ color: new T.Color().setHSL(hue, .85, .55), shininess: 80 }));
      ball.scale.y = 1.15;
      const str = new T.Mesh(new T.CylinderGeometry(.05, .05, 14), new T.MeshBasicMaterial({ color: '#eee' }));
      str.position.y = -r.r - 7;
      mesh.add(ball, str);
      mesh.userData.ball = ball;
    } else {
      mesh = new T.Mesh(new T.TorusGeometry(r.r, r.kind === 'flat' ? 1.1 : .7, 10, 40), new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#000000' }));
      if (r.kind === 'flat') mesh.rotation.x = Math.PI / 2;
      else mesh.rotation.y = r.yaw;
    }
    mesh.position.set(r.x, r.y, r.z);
    g.add(mesh);
    return mesh;
  });
  const pads = run.pads.map(p => {
    const m = pad(p.r, '#ffd21f');
    m.position.set(p.x, p.y + .25, p.z);
    g.add(m);
    return m;
  });
  let target = null, boat = null;
  const t = run.target;
  if (t?.kind === 'pad') {
    target = pad(t.r);
    target.position.set(t.x, t.y + .2, t.z);
    g.add(target);
    // A flag so you can see it from afar.
    const flag = beacon();
    flag.position.set(t.x + t.r + 2, t.y, t.z);
    g.add(flag);
  } else if (t?.kind === 'deck') {
    boat = makeBoat(t);
    g.add(boat);
  }
  const thermals = run.thermals.map(th => {
    const m = thermal(th);
    g.add(m);
    return m;
  });
  return { group: g, rings, pads, target, boat, thermals };
}

function pad(r) {
  const m = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshLambertMaterial({ map: targetTex, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

function beacon() {
  const g = new T.Group();
  const pole = new T.Mesh(new T.CylinderGeometry(.2, .2, 14), new T.MeshLambertMaterial({ color: '#eeeeee' }));
  pole.position.y = 7;
  const flag = new T.Mesh(new T.PlaneGeometry(5, 3), new T.MeshLambertMaterial({ color: '#ff5a1f', side: T.DoubleSide }));
  flag.position.set(2.5, 12.5, 0);
  g.add(pole, flag);
  return g;
}

function makeBoat(t) {
  const g = new T.Group();
  const hull = new T.Mesh(new T.BoxGeometry(36, 5, 12), new T.MeshLambertMaterial({ color: '#2b3d63' }));
  hull.position.y = .5;
  const deck = new T.Mesh(new T.BoxGeometry(36, .4, 12), new T.MeshLambertMaterial({ color: '#c8b18a' }));
  deck.position.y = t.deck - .2;
  const cabin = new T.Mesh(new T.BoxGeometry(8, 5, 9), new T.MeshLambertMaterial({ color: '#f2f2ec' }));
  cabin.position.set(-12, t.deck + 2.5, 0);
  const stack = new T.Mesh(new T.CylinderGeometry(1.2, 1.4, 4), new T.MeshLambertMaterial({ color: '#f26a1b' }));
  stack.position.set(-12, t.deck + 7, 0);
  const tgt = pad(t.r);
  tgt.position.set(4, t.deck + .05, 0);
  g.add(hull, deck, cabin, stack, tgt);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

const moteTex = canvasTex(32, 32, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});

function thermal(th) {
  const g = new T.Group();
  const base = terrain(th.x, th.z);
  const cyl = new T.Mesh(new T.CylinderGeometry(th.r * .7, th.r * .5, th.top - base, 24, 1, true),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.FrontSide, fog: false,
      vertexShader: 'varying float vF; varying float vH; void main(){ vec4 w = modelViewMatrix * vec4(position,1.); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-w.xyz))); vH = uv.y; gl_Position = projectionMatrix * w; }',
      fragmentShader: 'varying float vF; varying float vH; void main(){ float a = pow(vF, 1.6) * (1. - smoothstep(.75, 1., vH)) * smoothstep(0., .2, vH) * .3; gl_FragColor = vec4(1., .94, .78, a); }',
    }));
  cyl.position.set(th.x, (th.top + base) / 2, th.z);
  g.add(cyl);
  // Rising motes.
  const n = 160, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = Math.sqrt(rand()) * th.r * .7;
    pos.set([th.x + Math.cos(a) * d, base + rand() * (th.top - base), th.z + Math.sin(a) * d], i * 3);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const pts = new T.Points(geo, new T.PointsMaterial({ color: '#fff6d8', size: 1.6, map: moteTex, alphaTest: .05, transparent: true, opacity: .8, depthWrite: false }));
  pts.userData = { base, top: th.top, w: th.w };
  g.add(pts);
  g.userData.pts = pts;
  return g;
}

export function tickThermal(g, dt) {
  const pts = g.userData.pts, p = pts.geometry.attributes.position, { base, top, w } = pts.userData;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) + w * 1.6 * dt;
    if (y > top) y = base;
    p.setY(i, y);
  }
  p.needsUpdate = true;
}

// ── Craft models (all face -z, origin at the pilot's feet / wheels) ──

const mat = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o });
function pilot(suit = '#f26a1b') {
  const g = new T.Group();
  const body = new T.Mesh(new T.CapsuleGeometry(.32, .9, 4, 8), mat(suit));
  body.position.y = 1.05;
  const head = new T.Mesh(new T.SphereGeometry(.24, 12, 10), mat('#f0c9a2'));
  head.position.y = 1.85;
  const helmet = new T.Mesh(new T.SphereGeometry(.27, 12, 8, 0, 6.3, 0, 1.7), mat('#ffffff'));
  helmet.position.y = 1.88;
  const visor = new T.Mesh(new T.BoxGeometry(.34, .1, .1), mat('#1b2a3a'));
  visor.position.set(0, 1.86, -.22);
  g.add(body, head, helmet, visor);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function makeCraftModel(kind) {
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  root.userData.body = body;
  if (kind === 'glider') {
    // Delta wing over a prone pilot.
    const shape = new T.Shape();
    shape.moveTo(0, -2.2); shape.lineTo(5.2, 1.3); shape.lineTo(4.6, 1.6); shape.lineTo(0, .6); shape.lineTo(-4.6, 1.6); shape.lineTo(-5.2, 1.3); shape.closePath();
    const wing = new T.Mesh(new T.ShapeGeometry(shape), new T.MeshLambertMaterial({ color: '#ffd21f', side: T.DoubleSide }));
    wing.rotation.x = -Math.PI / 2; wing.position.y = 2.6;
    const stripe = new T.Mesh(new T.ShapeGeometry(new T.Shape([new T.Vector2(0, -2.2), new T.Vector2(1.2, -1.4), new T.Vector2(0, .6), new T.Vector2(-1.2, -1.4)])), new T.MeshLambertMaterial({ color: '#f26a1b', side: T.DoubleSide }));
    stripe.rotation.x = -Math.PI / 2; stripe.position.y = 2.62;
    const keel = new T.Mesh(new T.CylinderGeometry(.04, .04, 3.6), mat('#999'));
    keel.rotation.x = Math.PI / 2; keel.position.y = 2.55;
    const bar = new T.Mesh(new T.CylinderGeometry(.035, .035, 1.6), mat('#999'));
    bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.25, -.5);
    const p = pilot('#2d6fd2');
    p.rotation.x = -Math.PI / 2 + .15; p.position.set(0, 1.5, 1.1);
    body.add(wing, stripe, keel, bar, p);
    wing.castShadow = true;
  } else if (kind === 'plane') {
    const white = mat('#f6f4ef'), orange = mat('#f26a1b'), dark = mat('#26313d');
    const fus = new T.Mesh(new T.CylinderGeometry(.75, .35, 7.5, 12), white);
    fus.rotation.x = Math.PI / 2; fus.position.y = 1.8;
    const nose = new T.Mesh(new T.ConeGeometry(.75, 1.2, 12), orange);
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.8, -4.3);
    const cockpit = new T.Mesh(new T.SphereGeometry(.7, 12, 8, 0, 6.3, 0, 1.4), new T.MeshPhongMaterial({ color: '#7fc6ee', shininess: 90 }));
    cockpit.scale.set(1, .8, 1.6); cockpit.position.set(0, 2.35, -1.3);
    const wing = new T.Mesh(new T.BoxGeometry(10.5, .18, 1.6), white);
    wing.position.set(0, 2.55, -1.2);
    const tips = [-1, 1].map(s => { const t = new T.Mesh(new T.BoxGeometry(.9, .2, 1.62), orange); t.position.set(s * 4.8, 2.56, -1.2); return t; });
    const tail = new T.Mesh(new T.BoxGeometry(3.4, .12, .9), white); tail.position.set(0, 2, 3.3);
    const fin = new T.Mesh(new T.BoxGeometry(.12, 1.5, 1.1), orange); fin.position.set(0, 2.7, 3.4);
    const prop = new T.Mesh(new T.BoxGeometry(2.2, .14, .06), dark); prop.position.set(0, 1.8, -4.95);
    const gear = [[-1, -.9], [1, -.9], [0, 3]].map(([x, z]) => { const w = new T.Mesh(new T.CylinderGeometry(.32, .32, .2, 10), dark); w.rotation.z = Math.PI / 2; w.position.set(x, .32, z); return w; });
    body.add(fus, nose, cockpit, wing, ...tips, tail, fin, prop, ...gear);
    root.userData.prop = prop;
    body.traverse(o => { if (o.isMesh) o.castShadow = true; });
  } else if (kind === 'jetpack') {
    const p = pilot('#d63a3a');
    const pack = new T.Group();
    for (const s of [-1, 1]) {
      const tank = new T.Mesh(new T.CylinderGeometry(.16, .16, .9, 10), mat('#c9ced4'));
      tank.position.set(s * .2, 1.15, .32);
      const nozzle = new T.Mesh(new T.ConeGeometry(.14, .25, 10, 1, true), mat('#444'));
      nozzle.position.set(s * .2, .6, .32); nozzle.rotation.x = Math.PI;
      pack.add(tank, nozzle);
    }
    const flames = [-1, 1].map(s => {
      const f = new T.Mesh(new T.ConeGeometry(.12, 1.2, 8), new T.MeshBasicMaterial({ color: '#ffb23d', transparent: true, opacity: .9 }));
      f.rotation.x = Math.PI; f.position.set(s * .2, -.05, .32);
      return f;
    });
    body.add(p, pack, ...flames);
    root.userData.flames = flames;
    pack.traverse(o => { if (o.isMesh) o.castShadow = true; });
  } else {
    const p = pilot('#7b3fd1');
    body.add(p);
    root.userData.diver = p;
    // Canopy: a curved ram-air wing on lines.
    const canopy = new T.Group();
    const cells = 7;
    for (let i = 0; i < cells; i++) {
      const a = (i - (cells - 1) / 2) * .17;
      const cell = new T.Mesh(new T.BoxGeometry(1.2, .45, 3.2), mat(i % 2 ? '#ff5a1f' : '#ffd21f', { emissive: i % 2 ? '#7a2208' : '#6e5200' }));
      cell.position.set(Math.sin(a) * 8, Math.cos(a) * 8 - 8 + 8.2, 0);
      cell.rotation.z = -a;
      canopy.add(cell);
    }
    const lineMat = new T.LineBasicMaterial({ color: '#333' });
    const pts = [];
    for (const s of [-1, 1]) for (const k of [.3, 1]) { pts.push(new T.Vector3(s * .25, 1.6, 0), new T.Vector3(s * 4 * k, 8, (k - .65) * 2)); }
    canopy.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), lineMat));
    canopy.traverse(o => { if (o.isMesh) o.castShadow = true; });
    canopy.visible = false;
    root.add(canopy);
    root.userData.canopy = canopy;
  }
  return root;
}

// The academy's jump plane, for the skydive intro.
export function makeJumpPlane() {
  const m = makeCraftModel('plane');
  m.scale.setScalar(1.8);
  return m;
}

export { T };
export const WORLD_HALF = HALF;
