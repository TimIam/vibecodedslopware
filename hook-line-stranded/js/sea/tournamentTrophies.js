// The five trophies as real models, and a small turntable canvas for the panels.
//   createTrophy(id, metal 'gold'|'silver'|'bronze') -> Group, ~0.5 m tall, base at y 0
//   trophyCanvas(id, metal, {w,h}) -> { canvas, dispose() }   (its own renderer, freed on dispose)
import * as THREE from 'three';

const METALS = { gold: [0xf2b63c, 0.2], silver: [0xd6dde2, 0.18], bronze: [0xb36a38, 0.27], tin: [0x9ea6a8, 0.42], none: [0x17303a, 0.6] };
const metal = (k, extra) => new THREE.MeshPhysicalMaterial({ color: METALS[k][0], roughness: METALS[k][1], metalness: k === 'none' ? 0.3 : 1, clearcoat: 0.3, clearcoatRoughness: 0.2, ...extra });
const lathe = (pts, mat, seg = 64) => new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(pts.length * 7), seg), mat);
const tube = (pts, r, mat, seg = 48) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 12), mat);

// a sculpted fish, nose +Z, length 1: lofted body, crescent tail, fins with thickness
function fishShape(mat, { deep = 0.15, bill = 0 } = {}) {
  const g = new THREE.Group(), N = 40, M = 24, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, h = deep * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.66)), 0.92) * (1 - u * 0.15) + 0.012 * u, z = 0.5 - u * 0.86;
    for (let j = 0; j <= M; j++) { const a = j / M * Math.PI * 2; pos.push(Math.cos(a) * h * 0.62, Math.sin(a) * h, z); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setIndex(idx); body.computeVertexNormals();
  g.add(new THREE.Mesh(body, mat));
  const fin = pts => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) s.quadraticCurveTo(...pts[i]); const e = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 10 }); e.translate(0, 0, -0.004); e.rotateY(-Math.PI / 2); return new THREE.Mesh(e, mat); };
  // shape x runs toward the nose, y up
  const tail = fin([[-0.32, 0], [-0.38, 0.08, -0.52, 0.2], [-0.44, 0.06, -0.41, 0], [-0.44, -0.06, -0.52, -0.2], [-0.38, -0.08, -0.32, 0]]);
  const top = fin([[0.14, deep * 0.86], [0.08, deep + 0.14, -0.02, deep + 0.12], [0.02, deep, -0.08, deep * 0.8]]), low = fin([[-0.08, -deep * 0.75], [-0.12, -deep - 0.08, -0.2, -deep - 0.07], [-0.16, -deep * 0.8, -0.2, -deep * 0.5]]);
  g.add(tail, top, low);
  for (const s of [-1, 1]) {
    const p = fin([[0.2, 0], [0.1, 0.05, -0.04, 0.02], [0.08, -0.04, 0.2, 0]]); p.position.x = s * deep * 0.55; p.rotation.set(0.3, 0, s * 0.35); g.add(p);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.08 })); eye.position.set(s * deep * 0.42, deep * 0.2, 0.385); g.add(eye);
  }
  if (bill) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.016, bill, 12), mat); b.rotation.x = Math.PI / 2; b.position.z = 0.48 + bill / 2; g.add(b); }
  return g;
}
function wood(color = 0x5b3420) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), k = new THREE.Color(color);
  x.fillStyle = `#${k.getHexString()}`; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 170; i++) { x.strokeStyle = `rgba(${i % 3 ? '20,8,2' : '255,210,160'},${0.04 + (i * 7 % 10) * 0.012})`; x.lineWidth = 0.6 + (i * 13 % 5) * 0.5; const y = i * 37.7 % 256; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + Math.sin(i) * 12, 170, y - Math.cos(i * 2) * 12, 256, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshPhysicalMaterial({ map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25 });
}
const stone = () => new THREE.MeshPhysicalMaterial({ color: 0x14181c, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 });
const plinth = (g, r, h, mat, band) => {
  g.add(lathe([[0, 0], [r, 0], [r * 1.02, 0.01], [r, h * 0.35], [r * 0.9, h * 0.5], [r * 0.86, h * 0.9], [r * 0.82, h], [0, h]], mat));
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.905, r * 0.915, h * 0.26, 48, 1, true, -0.55, 1.1), band); plate.position.y = h * 0.68; g.add(plate);
};

export function createTrophy(id, tier = 'gold') {
  const g = new THREE.Group(), m = metal(tier), ghost = tier === 'none', put = (o, x, y, z, s = 1) => { o.position.set(x, y, z); o.scale.setScalar(s); g.add(o); return o; };
  const W = c => ghost ? metal('none') : wood(c), S = () => ghost ? metal('none') : stone();
  if (id === 'flotsam_open') {
    // plank, tin cup with a dent, rope handle, cork float and a hook hung off the rim
    const s = new THREE.Shape([[-0.2, -0.1], [0.17, -0.12], [0.21, -0.03], [0.19, 0.1], [-0.08, 0.12], [-0.21, 0.09]].map(p => new THREE.Vector2(...p)));
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 }); e.rotateX(-Math.PI / 2); { const uv = e.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3); }
    put(new THREE.Mesh(e, W(0x8d7355)), 0, 0.008, 0);
    const cup = lathe([[0, 0.055], [0.075, 0.055], [0.08, 0.07], [0.086, 0.15], [0.094, 0.26], [0.101, 0.272], [0.095, 0.28], [0.088, 0.262], [0.08, 0.15], [0.07, 0.075], [0, 0.072]], metal(ghost ? 'none' : tier === 'gold' ? 'gold' : tier, { roughness: 0.38 }));
    const p = cup.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.exp(-((x + 0.05) ** 2 + (y - 0.19) ** 2 + (z - 0.08) ** 2) / 0.0016); p.setXYZ(i, x + d * 0.012, y, z - d * 0.02); } cup.geometry.computeVertexNormals(); g.add(cup);
    const rope = new THREE.MeshStandardMaterial({ color: ghost ? 0x17303a : 0xb79a68, roughness: 1 });
    for (const k of [0, Math.PI]) { const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI, q = i * 0.9 + k; pts.push([0.085 + Math.sin(a) * 0.075 + Math.cos(q) * 0.006, 0.24 - i / 60 * 0.14 + Math.sin(q) * 0.006, Math.sin(q) * 0.006]); } g.add(tube(pts, 0.0065, rope, 160)); }
    const cork = lathe([[0, -0.034], [0.022, -0.03], [0.034, 0], [0.022, 0.03], [0, 0.034]], new THREE.MeshPhysicalMaterial({ color: ghost ? 0x17303a : 0xc23b2a, roughness: 0.4, clearcoat: 0.7 })); put(cork, -0.14, 0.078, 0.05); cork.rotation.z = 1.1;
    const f = fishShape(m, { deep: 0.17 }); put(f, 0, 0.3, 0, 0.23); f.rotation.set(-1.15, 0.5, 0);
  } else if (id === 'skipjack_scramble') {
    plinth(g, 0.13, 0.09, S(), m);
    g.add(tube([[0, 0.09, 0], [0.015, 0.2, 0.01], [-0.01, 0.34, -0.01], [0, 0.44, 0]], 0.009, m));
    for (let i = 0; i < 3; i++) { const a = i * 2.094, f = fishShape(m, { deep: 0.17 }); put(f, Math.cos(a) * 0.085, 0.2 + i * 0.1, Math.sin(a) * 0.085, 0.24); f.rotation.set(-0.55, -a, 0, 'YXZ'); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; g.add(tube([[Math.cos(a) * 0.05, 0.088, Math.sin(a) * 0.05], [Math.cos(a) * 0.09, 0.13, Math.sin(a) * 0.09], [Math.cos(a + 0.5) * 0.1, 0.152, Math.sin(a + 0.5) * 0.1], [Math.cos(a + 0.8) * 0.075, 0.14, Math.sin(a + 0.8) * 0.075]], 0.009, m, 24)); }
  } else if (id === 'big_one') {
    plinth(g, 0.14, 0.1, S(), m);
    // one enormous hook, eye at the top, barb gleaming, line whipped round the shank
    g.add(tube([[0.07, 0.47, 0], [0.072, 0.36, 0], [0.068, 0.24, 0], [0.04, 0.145, 0], [-0.03, 0.115, 0], [-0.1, 0.155, 0], [-0.118, 0.24, 0], [-0.108, 0.3, 0]], 0.0135, m, 90));
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.009, 16, 40), m); put(eye, 0.07, 0.496, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0145, 0.07, 20), m); put(tip, -0.101, 0.331, 0); tip.rotation.z = -0.2;
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.05, 14), m); put(barb, -0.083, 0.282, 0); barb.rotation.z = -2.5;
    const line = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * 14 * 6.283; line.push([0.071 + Math.cos(a) * 0.017, 0.38 + i / 200 * 0.075, Math.sin(a) * 0.017]); } g.add(tube(line, 0.0032, new THREE.MeshStandardMaterial({ color: ghost ? 0x17303a : 0x9b2a25, roughness: 0.7 }), 500));
    const f = fishShape(m, { deep: 0.13, bill: 0.24 }); put(f, -0.01, 0.235, 0.0, 0.26); f.rotation.set(-0.5, Math.PI / 2, 0, 'YXZ');
  } else if (id === 'blue_slam') {
    plinth(g, 0.14, 0.08, S(), m);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.add(tube([[Math.cos(a) * 0.09, 0.08, Math.sin(a) * 0.09], [Math.cos(a) * 0.05, 0.13, Math.sin(a) * 0.05], [Math.cos(a) * 0.09, 0.19, Math.sin(a) * 0.09], [Math.cos(a) * 0.142, 0.27, Math.sin(a) * 0.142]], 0.0095, m)); }
    const sea = new THREE.SphereGeometry(0.128, 72, 48), p = sea.attributes.position, v = new THREE.Vector3(), col = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = Math.sin(v.x * 60 + v.z * 25) * 0.004 + Math.sin(v.z * 75 - v.x * 30) * 0.003; if (v.y > 0.012) { const e = Math.hypot(v.x, v.z), r = 0.127; const k = Math.min(1, r / Math.max(e, 0.001)); v.y = 0.012 + w; v.x *= Math.min(1, k); } p.setXYZ(i, v.x, v.y, v.z); const c = new THREE.Color().lerpColors(new THREE.Color(0x02203c), new THREE.Color(w > 0.004 ? 0xd8f3ff : 0x1486a8), THREE.MathUtils.clamp((v.y + 0.12) / 0.14, 0, 1)); col.push(c.r, c.g, c.b); }
    sea.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sea.computeVertexNormals();
    put(new THREE.Mesh(sea, ghost ? metal('none') : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, clearcoat: 1 })), 0, 0.31, 0);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.138, 64, 40), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.2, depthWrite: false })); put(glass, 0, 0.31, 0); glass.renderOrder = 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.007, 14, 90), m); put(ring, 0, 0.31, 0); ring.rotation.set(Math.PI / 2 - 0.4, 0.15, 0);
    const f = fishShape(m, { deep: 0.17 }); put(f, 0.01, 0.365, 0, 0.13); f.rotation.set(-0.7, 0.9, 0, 'YXZ');
  } else {
    plinth(g, 0.17, 0.1, W(0x3a1a12), m);
    g.add(lathe([[0, 0.1], [0.085, 0.1], [0.088, 0.112], [0.05, 0.128], [0.022, 0.155], [0.02, 0.18], [0.034, 0.192], [0.02, 0.205], [0.03, 0.225], [0.085, 0.262], [0.118, 0.32], [0.128, 0.39], [0.14, 0.44], [0.146, 0.446], [0.138, 0.45], [0.12, 0.39], [0.1, 0.32], [0, 0.26]], m, 96));
    for (const s of [-1, 1]) {
      // tentacle handles that taper and curl
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = -1.25 + u * 5.2, r = 0.085 * (1 - u * 0.62); pts.push([s * (0.135 + Math.cos(a) * r + 0.03), 0.345 + Math.sin(a) * r * 1.25 + u * 0.045, Math.sin(u * 3) * 0.012]); }
      const t = tube(pts, 0.013, m, 80), q = t.geometry.attributes.position, c = new THREE.CatmullRomCurve3(pts.map(k => new THREE.Vector3(...k))), v = new THREE.Vector3();
      for (let i = 0; i < q.count; i++) { const u = Math.floor(i / 13) / 80, o = c.getPointAt(Math.min(1, u)); v.fromBufferAttribute(q, i).sub(o).multiplyScalar(1.15 - u * 0.8).add(o); q.setXYZ(i, v.x, v.y, v.z); } t.geometry.computeVertexNormals(); g.add(t);
      for (let i = 4; i < 30; i += 3) { const o = c.getPointAt(i / 40), b = new THREE.Mesh(new THREE.SphereGeometry(0.0062 * (1.1 - i / 45), 10, 8), m); b.position.set(o.x, o.y, o.z + 0.013 * (1.1 - i / 50)); g.add(b); }
    }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.add(tube([[Math.cos(a) * 0.055, 0.238, Math.sin(a) * 0.055], [Math.cos(a + 0.12) * 0.105, 0.285, Math.sin(a + 0.12) * 0.105], [Math.cos(a + 0.22) * 0.122, 0.33, Math.sin(a + 0.22) * 0.122]], 0.0055, m, 12)); }
    const f = fishShape(m, { deep: 0.17 }); put(f, 0, 0.545, 0, 0.3); f.rotation.set(-0.75, 0.6, 0, 'YXZ');
    g.add(tube([[0, 0.27, 0], [0.01, 0.4, 0.01], [0, 0.5, -0.01]], 0.016, m, 20));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function studio() {
  const s = new THREE.Scene(), panel = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5f8796, side: THREE.BackSide })));
  panel(0xffe2b8, 9, 5, 9, 9, 6, 6); panel(0xbfe6ff, 5, 3, 10, -10, 3, 3); panel(0xffffff, 6, 12, 3, 0, 11, -2); panel(0xff9a4a, 3, 14, 2, 0, -3, -11); panel(0xffffff, 4, 1, 9, 3, 2, 12);
  return s;
}
export function trophyCanvas(id, tier, { w = 260, h = 300 } = {}) {
  const canvas = document.createElement('canvas'); canvas.className = 'tn-trophy';
  let r; try { r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return { canvas, dispose() {} }; }
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), room = studio(), env = pm.fromScene(room, 0.02).texture; scene.environment = env;
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 10), obj = createTrophy(id, tier); scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), size = Math.max(box.max.y - box.min.y, (box.max.x - box.min.x) * h / w * 1.05);
  cam.position.set(0, c.y + size * 0.42, size * 2.75); cam.lookAt(0, c.y, 0);
  const key = new THREE.DirectionalLight(0xffedd0, 1.6); key.position.set(1, 2, 2); scene.add(key);
  let raf = 0, live = true; const draw = now => { if (!live) return; obj.rotation.y = 0.45 + now * 0.0006; r.render(scene, cam); raf = requestAnimationFrame(draw); }; draw(0);
  return { canvas, dispose() { live = false; cancelAnimationFrame(raf); env.dispose(); pm.dispose(); for (const s of [scene, room]) s.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); r.dispose(); r.forceContextLoss(); } };
}
