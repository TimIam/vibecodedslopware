import * as THREE from "three";
import { MEMBERS, TORN, ASBUILT, RINGS, DIM, rnd } from "./members.js";
import { FINDINGS, has } from "./data.js";

const TONE = { steel: 0xe9edf0, deck: 0xa9aba6, conc: 0xc9c5bb, asphalt: 0x55585a, paint: 0xf4f4ee, rust: 0x7a4a2e, work: 0xe0a21a };
const SOOT = new THREE.Color(0x1d1a18), RED = new THREE.Color(0xd8341c), HOT = new THREE.Color(0xff5a2b), WORK = new THREE.Color(0xe0a21a), GHOST = new THREE.Color(0x2b7f9e);
const V = (a) => new THREE.Vector3(...a);

export function frame(a, b) { // axes for a member: length, height, width
  const d = V(b).sub(V(a)), len = d.length(); d.normalize();
  const up = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const w = new THREE.Vector3().crossVectors(d, up).normalize(), h = new THREE.Vector3().crossVectors(w, d).normalize();
  return { d, h, w, len };
}

export function buildScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9c7cb); // flat studio backdrop: no sky, clouds, haze or waves
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2600);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8f90, 1.75));
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.5); sun.position.set(-150, 260, 170);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.25;
  Object.assign(sun.shadow.camera, { left: -270, right: 270, top: 170, bottom: -170, near: 20, far: 700 });
  scene.add(sun);

  // everything that depends on the day lives in one group and is rebuilt when the day changes
  const live = {}; let group = null;
  function rebuild() {
  if (group) { group.traverse((o) => { o.geometry?.dispose(); for (const q of [o.material].flat()) if (q) { q.map?.dispose(); q.dispose(); } o.isInstancedMesh && o.dispose(); }); scene.remove(group); }
  group = new THREE.Group(); scene.add(group);
  const kind = Object.fromEntries(FINDINGS.map((f) => [f.id, f.kind || "damage"]));
  const cube = new THREE.BoxGeometry(1, 1, 1), mtx = new THREE.Matrix4(), col = new THREE.Color();
  const place = (mesh, i, r) => {
    const { d, h, w, len } = frame(r.a, r.b), c = V(r.a).add(V(r.b)).multiplyScalar(0.5);
    mtx.makeBasis(d.multiplyScalar(len), h.multiplyScalar(r.h), w.multiplyScalar(r.w)).setPosition(c); mesh.setMatrixAt(i, mtx);
  };
  const batch = (rows, mat, shadow = true) => {
    const mesh = new THREE.InstancedMesh(cube, mat, rows.length);
    rows.forEach((r, i) => { place(mesh, i, r); mesh.setColorAt(i, col.set(0xffffff)); });
    mesh.castShadow = mesh.receiveShadow = shadow; mesh.frustumCulled = false; group.add(mesh); return mesh;
  };
  const solidRows = MEMBERS.filter((r) => !r.ghost), ghostRows = MEMBERS.filter((r) => r.ghost);
  const solid = batch(solidRows, new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 }));
  const ghost = batch(ghostRows, new THREE.MeshStandardMaterial({ color: GHOST, transparent: true, opacity: 0.42, depthWrite: false, roughness: 1 }), false);
  const built = batch(ASBUILT, new THREE.MeshBasicMaterial({ color: 0x1c5f86, transparent: true, opacity: 0.2, depthWrite: false }), false);

  // torn steel: a ragged fan of thin plates at each broken end
  const pos = [], tornF = [];
  for (const t of TORN) {
    const n = V(t.dir).normalize(), u = new THREE.Vector3().crossVectors(n, new THREE.Vector3(0.3, 1, 0.2)).normalize(), v = new THREE.Vector3().crossVectors(n, u), o = V(t.at);
    const R = Math.max(t.w, t.h) / 2, r2 = Math.min(t.w, t.h) / 2, count = 9 + Math.round(R * 4);
    const wide = t.w > t.h;
    const at = (a, q, l) => o.clone().addScaledVector(u, Math.cos(a) * (wide ? R : r2) * q).addScaledVector(v, Math.sin(a) * (wide ? r2 : R) * q).addScaledVector(n, l);
    for (let i = 0; i < count; i++) {
      const a0 = i / count * Math.PI * 2, a1 = a0 + (1.1 + rnd()) / count * Math.PI * 2, L = (0.5 + rnd() * 1.4) * Math.min(1.6, 0.5 + R);
      const p = [at(a0, 1.05, -0.4), at(a1, 1.05, -0.4), at((a0 + a1) / 2 + rnd() * 0.3, 0.6 + rnd() * 0.8, L)];
      for (const q of p) pos.push(q.x, q.y, q.z); tornF.push(t.f);
    }
  }
  const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  tg.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); tg.computeVertexNormals();
  const tornMesh = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })); tornMesh.castShadow = true; group.add(tornMesh);

  // two tracks at z = +2.5 and -2.5; the one nearer the road is lifted for about 500 m
  const tracks = [], X = 372, sl = [];
  for (const z of [2.5, -2.5]) for (let x = -X; x < X; x += 1.2) if (z > 0 || !has(18) || Math.abs(x) > 253) {
    const hurt = has(8) && z > 0 && x > -127 && x < -110, r = hurt ? (rnd() - 0.5) : 0; if (hurt && rnd() < 0.35) continue;
    sl.push({ a: [x + r, 36.05 + Math.abs(r) * 0.3, z - 1.3], b: [x - r * 1.4, 36.05, z + 1.3], w: 0.28, h: 0.2 });
  }
  const sleepers = batch(sl, new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: 1 })); sleepers.castShadow = false;
  const railMat = new THREE.MeshStandardMaterial({ color: 0x6b5a4c, roughness: 0.5, metalness: 0.5 });
  const run = (x0, x1, z) => tracks.push({ a: [x0, 36.28, z], b: [x1, 36.28, z], w: 0.12, h: 0.22 });
  for (const g of [-0.76, 0.76]) {
    if (has(8)) { run(-X, -127, 2.5 + g); run(-111, X, 2.5 + g); } else run(-X, X, 2.5 + g);
    if (has(18)) { run(-X, -253, -2.5 + g); run(253, X, -2.5 + g); } else run(-X, X, -2.5 + g); }
  batch(tracks, railMat);
  if (has(8)) for (const [g, up, out] of [[-0.76, 1.7, 1.2], [0.76, 0.7, -0.9]]) { // buckled rails at the Kerch end
    const c = new THREE.CatmullRomCurve3([[-127, 36.28, 2.5 + g], [-123, 36.4, 2.5 + g + out * 0.3], [-119.5, 36.3 + up, 2.5 + g + out], [-117, 36.5 + up * 0.5, 2.5 + g + out * 1.3]].map(V));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.09, 5), railMat));
  }

  // soot and holes on flat surfaces
  const tex = (paint) => { const c = document.createElement("canvas"); c.width = c.height = 256; paint(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const blot = tex((g) => { for (let i = 0; i < 90; i++) { const a = rnd() * 6.28, d = rnd() ** 1.5 * 80, r = 12 + rnd() * 34, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(20,17,15,.13)"); q.addColorStop(1, "rgba(20,17,15,0)"); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } });
  const holeT = tex((g) => { g.fillStyle = "#0c0b0a"; g.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.283, r = 70 + rnd() * 45; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill(); });
  const decal = (t, x, y, z, w, d, op = 1) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); group.add(p); return p; };
  if (has(8)) { decal(blot, -118, 36.17, 0, 44, 15); decal(blot, -108, 36.18, 1, 26, 15); decal(holeT, -119, 36.2, 2.4, 5, 4); }
  if (has(10)) for (const [x, z] of [[18.5, -4.5], [-34.5, -5], [-71.5, 1.5]]) { decal(blot, x, 36.17, z, 15, 9); decal(holeT, x, 36.2, z, 2.6, 2.1); }
  if (has(11)) decal(blot, 96, 36.17, 0, 17, 14, 0.8); if (has(12)) for (const x of [120, 133, 150]) decal(blot, x, 36.17, 1.5, 13, 9, 0.7);
  if (has(8)) for (const x of [-141, -163]) { decal(blot, x, 36.17, 2, 12, 9, 0.7); }
  // fragment pits on the Kerch support base
  const pits = []; if (has(4)) for (let i = 0; i < 90; i++) { const x = -115.5 + (rnd() - 0.5) * 15, z = -5 - rnd() * 11.5; pits.push({ a: [x, 3.02, z], b: [x + 0.2 + rnd() * 0.4, 3.02, z], w: 0.2 + rnd() * 0.3, h: 0.05 }); }
  if (pits.length) batch(pits, new THREE.MeshBasicMaterial({ color: 0x26211d }), false);

  live.paint = function ({ mark, sel }) {
    const pick = (r, base) => {
      col.set(base); if (r.soot) col.lerp(SOOT, Math.min(0.92, r.soot * 0.95));
      if (r.f && (mark || r.f === sel)) { const k = kind[r.f] === "work" ? WORK : r.f === sel ? HOT : RED; col.lerp(k, r.soft ? (r.f === sel ? 0.45 : 0.16) : r.f === sel ? 0.8 : 0.6); }
      return col;
    };
    solidRows.forEach((r, i) => solid.setColorAt(i, pick(r, TONE[r.tone]))); solid.instanceColor.needsUpdate = true;
    const c = tg.attributes.color; tornF.forEach((f, i) => { pick({ f, soot: 0.75 }, TONE.steel); for (let j = 0; j < 3; j++) c.setXYZ(i * 3 + j, col.r, col.g, col.b); }); c.needsUpdate = true;
    ghost.material.opacity = sel === 16 ? 0.65 : 0.42;
  };
  Object.assign(live, { ghost, built });
  }
  rebuild();

  // water, seabed, fender rings
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshStandardMaterial({ color: 0x47706f, transparent: true, opacity: 0.88, roughness: 0.95 }));
  water.rotation.x = -Math.PI / 2; water.receiveShadow = true; water.renderOrder = 2; scene.add(water);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshStandardMaterial({ color: 0xa79f8a, roughness: 1 }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = DIM.SEABED; bed.receiveShadow = true; scene.add(bed);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xa89f8f, roughness: 1, side: THREE.DoubleSide });
  for (const [x, z, r] of RINGS) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 11.5, 36, 1, true), ringMat), t = new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 1 }));
    o.position.set(x, -2.9, z); t.position.set(x, 1.9, z); t.rotation.x = -Math.PI / 2; o.castShadow = o.receiveShadow = t.receiveShadow = true; scene.add(o, t);
  }

  const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
  refreshShadows();
  return { renderer, scene, camera, water, live, rebuild, refreshShadows };
}
