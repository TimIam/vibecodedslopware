// Builds Gull Key in three.js: terrain, sea, sky, trees, town, airfield, lighthouse, clouds,
// plus the per-test props (rings, balloons, targets and thermals).
import * as T from '../three.module.js';
import { SIZE, HALF, terrain, fbm, smooth, BUILDINGS, RUNWAY, TOWN, LIGHTHOUSE, ground } from './terrain.js';

import { skyDome, lagoon } from './lagoon.js';
import { BOAT } from './sim.js';

const rand = (() => { let s = 12345; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })();


function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  return t;
}

export function buildWorld() {
  const scene = new T.Scene();
  scene.fog = new T.Fog('#9ad3f5', 290, 4500);
  const sky = skyDome();
  scene.add(sky, new T.HemisphereLight('#fffaff', '#9fb6df', 1.65));
  const sun = new T.DirectionalLight('#fff1d4', 2.25);
  sun.position.set(450, 600, -650);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 2000 });
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .09;
  scene.add(sun, sun.target);

  const {land, sea} = makeTerrain();
  scene.add(land, sea, makeTrees(land.material.map.image.getContext('2d')));
  scene.add(makeTown(), makeAirfield(), makeLighthouse());
  return { scene, sun, sky, sea, terrainGrid: land.geometry };
}

function makeTerrain() {
  const n = 400;
  const g = new T.PlaneGeometry(SIZE, SIZE, n, n);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const c = new T.Color();
  const sand = new T.Color('#ffe4a7'), grass = new T.Color('#a7d547'), lush = new T.Color('#218557'),
    dry = new T.Color('#e8c667'), rock = new T.Color('#957967'), snow = new T.Color('#fff9ee');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i);
    const slope = 1 - g.attributes.normal.getY(i);
    const patch = fbm(x / 85, z / 85, 3);
    const grove = fbm(x / 160 + 3, z / 160 - 7, 3);
    c.copy(grass).lerp(lush, smooth(.36, .63, grove))
      .lerp(dry, smooth(.57,.75,patch) * .55)
      .lerp(rock, smooth(.09,.26,slope + patch*.055))
      .lerp(snow, smooth(498,580,h + patch*43))
      .lerp(sand,1-smooth(3,7,h - patch*3));
    const strata = Math.sin(h * .24 + patch * 6 + x * .02);
    c.multiplyScalar(.76 + patch*.39 + smooth(.12,.28,slope)*strata*.12);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const map = canvasTex(2048, 2048, paintFields);
  const land = new T.Mesh(g, new T.MeshLambertMaterial({vertexColors:true,map,flatShading:true}));
  land.receiveShadow = true;
  return { land, sea: lagoon(pos, n) };
}

// Paint the surface in world metres so roads follow the slopes with no z-fighting.
function paintFields(g, w, h) {
  g.fillStyle = '#fff';
  g.fillRect(0,0,w,h);
  g.translate(w/2,h/2);
  g.scale(w/SIZE,h/SIZE);
  for (const [cx,cz,angle] of [[-1210,-200,.23],[-890,835,-.19],[155,840,.3],[325,205,-.32],[-675,-520,.15]]) {
    g.save(); g.translate(cx,cz); g.rotate(angle);
    for (let i=-2;i<=1;i++) for (let j=-2;j<=1;j++) {
      const x=i*93, y=j*66;
      g.fillStyle = ['#ffdd89','#b7ddce','#edffba','#e0e695','#a4cda2'][Math.floor(rand()*5)];
      g.fillRect(x,y,90,63);
      g.fillStyle = '#41553321';
      for (let u=0;u<90;u+=7) g.fillRect(x+u,y,3,63);
    }
    g.restore();
  }
  g.fillStyle='#92bd94';
  g.fillRect(RUNWAY.x-502,RUNWAY.z-71,1004,142);
  g.fillStyle='#f6ffcb';
  for(let x=-490;x<480;x+=54) g.fillRect(RUNWAY.x+x,RUNWAY.z-71,27,142);
  g.lineJoin = g.lineCap = 'round';
  const lanes = new Path2D('M-970 480 C-1600 400 -1680 50 -1600 -254 S-1270 -730 -930 -685 S-740 -234 -695 10 S-400 104 -320 180 S-40 205 185 410 S415 685 485 858 S660 940 700 1060 L935 1060 M700 940 V1195 M700 1060 H462 C180 1060 -240 1200 -564 1090 S-1230 910 -1340 715 S-1540 425 -1378 283');
  g.strokeStyle='#617f5f'; g.lineWidth=17; g.stroke(lanes);
  g.strokeStyle='#f9dfbe'; g.lineWidth=11; g.stroke(lanes);
  g.fillStyle='#47676170';
  for(const [x,z,bw,bd,bh] of BUILDINGS) g.fillRect(x-bw/2-bh*.35,z-bd/2,bw+bh*.35,bd+bh*.55);
}

function makeTrees(surface) {
  const grp = new T.Group();
  const spots = [];
  for (let i = 0; i < 26000 && spots.length < 5200; i++) {
    const x = (rand() - .5) * SIZE * .8, z = (rand() - .5) * SIZE * .7;
    const h = terrain(x, z);
    if (h < 6 || h > 430) continue;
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
  const crown = new T.IcosahedronGeometry(1, 0);
  crown.scale(5.4, 5.6, 5.1); crown.translate(0, 7, 0);
  const trunk = new T.CylinderGeometry(.45, .6, 3.5, 5); trunk.translate(0, 1.75, 0);
  const a = new T.InstancedMesh(crown, new T.MeshLambertMaterial({ color: '#ffffff' }), spots.length);
  const b = new T.InstancedMesh(trunk, new T.MeshLambertMaterial({ color: '#6b4a2f' }), spots.length);
  const mtx = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3(), col = new T.Color();
  spots.forEach(([x, y, z, k], i) => {
    q.setFromAxisAngle(new T.Vector3(0, 1, 0), rand() * 6);
    s.set(k, k * (.76 + rand() * .65), k);
    surface.fillStyle = '#05385469';
    surface.beginPath(); surface.ellipse(x-3*k,z+4*k,6*k,9*k,.65,0,Math.PI*2); surface.fill();
    mtx.compose(p.set(x, y - .3, z), q, s);
    a.setMatrixAt(i, mtx); b.setMatrixAt(i, mtx);
    col.set(['#197456','#307e46','#519532','#155d53','#72a331'][Math.floor(rand()*5)]);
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
    const geo = new T.BoxGeometry(w, ht - .25, d);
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
    const roof = new T.Mesh(new T.BoxGeometry(w + .6, .5, d + .6), new T.MeshLambertMaterial({ color: base === RUNWAY.h ? '#426789' : rand() < .5 ? '#e45e31' : '#b03b2d' }));
    roof.position.set(x, base + ht - .25, z);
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
  const tex = canvasTex(4096, 256, (g) => {
    g.scale(4,4);
    const w=1024,h=64;
    g.fillStyle = '#394352'; g.fillRect(0, 0, w, h);
    for (let i=0;i<25000;i++) {
      g.fillStyle=rand()<.5?'#14223230':'#faf9f711';
      g.fillRect(rand()*w,rand()*h,rand()*2,.35);
    }
    g.fillStyle='#14223218';
    for (let i=0;i<58;i++) {
      const x=90+rand()*80, y=h/2+(rand()<.5?-1:1)*(3+rand()*6);
      g.fillRect(x,y,rand()*130,.43);
      g.fillRect(w-x,y,-rand()*130,.43);
    }
    g.fillStyle='#ffedba';
    for (const y of [2,h-3]) g.fillRect(0,y,w,1);
    for (let x=0;x<w;x+=24) {
      g.fillRect(x,0,2,2); g.fillRect(x,h-2,2,2);
    }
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
  const sign = canvasTex(640, 96, (g, w, h) => {
    g.fillStyle = '#c63424'; g.fillRect(0, 0, w, h);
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
  const cap = new T.Mesh(new T.ConeGeometry(2.9,2,12),new T.MeshPhongMaterial({color:'#db2514'}));
  cap.position.copy(lamp.position); cap.position.y+=2.5;
  g.add(tower, deck, lamp, cap);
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
      const tube = r.kind === 'flat' ? 1.22 : .84;
      mesh = new T.Mesh(new T.TorusGeometry(r.r,tube,12,80),new T.MeshPhongMaterial({shininess:60}));
      const band = new T.TorusGeometry(r.r,tube*1.055,12,5,.26);
      const trim = new T.MeshBasicMaterial({color:'#fff9d5'});
      for(let j=0;j<8;j++) {
        const stripe = new T.Mesh(band,trim);
        stripe.rotation.z = j*Math.PI/4 - .13;
        mesh.add(stripe);
      }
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
  const hull = new T.Mesh(new T.BoxGeometry(BOAT.len, 5, BOAT.beam), new T.MeshLambertMaterial({ color: '#2b3d63' }));
  hull.position.y = .5;
  const deck = new T.Mesh(new T.BoxGeometry(BOAT.len, .4, BOAT.beam), new T.MeshLambertMaterial({ color: '#c8b18a' }));
  deck.position.y = t.deck - .2;
  const cabin = new T.Mesh(new T.BoxGeometry(8, 5, 13), new T.MeshLambertMaterial({ color: '#f2f2ec' }));
  cabin.position.set(-15, t.deck + 2.5, 0);
  const stack = new T.Mesh(new T.CylinderGeometry(1.2, 1.4, 4), new T.MeshLambertMaterial({ color: '#f26a1b' }));
  stack.position.set(-15, t.deck + 7, 0);
  const tgt = pad(t.r);
  tgt.position.set(BOAT.aft, t.deck + .05, 0);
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

export { T };
export const WORLD_HALF = HALF;
