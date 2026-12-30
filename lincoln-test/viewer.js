// Shows busts, all in the same marble and the same light. One canvas, one or two views side by side.
import * as THREE from "three";
import { GLTFLoader } from "./vendor/loaders/GLTFLoader.js";

const loader = new GLTFLoader(), cache = new Map();
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// How deep each vertex sits in a hollow, from the surface against a smoothed copy of itself. It darkens carved
// lines and sockets a little, as dust and bounced light do on real marble. The same rule for every bust.
function hollows(geo, size) {
  const p = geo.attributes.position, n = geo.attributes.normal, N = p.count, q = 1e5 / size;
  const id = new Uint32Array(N), keys = new Map(), P = [];
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`;
    let w = keys.get(k);
    if (w === undefined) { w = P.length / 3; keys.set(k, w); P.push(x, y, z); }
    id[i] = w;
  }
  const M = P.length / 3, ix = geo.index, T = (ix ? ix.count : N) / 3, tri = new Uint32Array(T * 3);
  for (let i = 0; i < T * 3; i++) tri[i] = id[ix ? ix.getX(i) : i];
  let cur = Float32Array.from(P);
  const deg = new Float32Array(M), snap = [], dep = new Float32Array(N), rounds = Math.min(60, Math.max(16, Math.round(Math.sqrt(M) / 5)));
  for (let t = 0; t < tri.length; t++) deg[tri[t]] += 2;
  for (let r = 1; r <= rounds; r++) {
    const s = new Float32Array(M * 3);
    for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = tri[t + e] * 3, b = tri[t + (e + 1) % 3] * 3;
      for (let c = 0; c < 3; c++) { s[a + c] += cur[b + c]; s[b + c] += cur[a + c]; }
    }
    for (let i = 0; i < M; i++) for (let c = 0; c < 3; c++) s[i * 3 + c] = deg[i] ? s[i * 3 + c] / deg[i] : cur[i * 3 + c];
    cur = s;
    if (r === Math.round(rounds / 6) || r === rounds) snap.push(cur);
  }
  for (let i = 0; i < N; i++) {
    const w = id[i] * 3; let d = 0;
    snap.forEach((s, k) => {
      const v = ((s[w] - P[w]) * n.getX(i) + (s[w + 1] - P[w + 1]) * n.getY(i) + (s[w + 2] - P[w + 2]) * n.getZ(i)) / size;
      d += Math.max(-0.35, Math.min(1, v * (k ? 95 : 260)));
    });
    dep[i] = d;
  }
  geo.setAttribute("aHollow", new THREE.BufferAttribute(dep, 1));
}

function marble(scale) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.46, clearcoat: 0.12, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uScale = { value: scale };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aHollow; varying float vHollow; varying vec3 vStone; uniform float uScale;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHollow = aHollow; vStone = position * uScale;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying float vHollow; varying vec3 vStone;
float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = .5, r = 0.; for (int i = 0; i < 4; i++) { r += a * n3(p); p = p * 2.07 + 3.1; a *= .5; } return r; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ vec3 q = vStone * 3.2; float w = fbm(q + 4.);
  float vein = 1. - smoothstep(0., .055, abs(fbm(q * vec3(1.,.55,1.) + w * 1.6) - .47));
  vec3 stone = mix(vec3(.80,.785,.75), vec3(.86,.85,.825), fbm(q * 2.3));
  stone = mix(stone, vec3(.60,.61,.62), vein * .16 * smoothstep(.35,.6,w));
  stone *= mix(vec3(1.), vec3(.50,.43,.36), clamp(vHollow, 0., 1.));
  stone *= 1. + .10 * clamp(-vHollow, 0., 1.);
  diffuseColor.rgb = stone; }`);
  };
  return m;
}

export function load(entry) {
  if (!cache.has(entry.id)) {
    const p = loader.loadAsync(`busts/${entry.id}/bust.glb?v=${entry.bytes}`).then((g) => {
      const box = new THREE.Box3(), root = g.scene; let sign = null;
      root.updateMatrixWorld(true);
      root.traverse((o) => { if (o.name === "signature") sign = o; });
      const inSign = (o) => { for (; o; o = o.parent) if (o === sign) return true; return false; };
      const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const m of meshes) if (!inSign(m)) box.expandByObject(m, true);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const k = Math.min(1 / size.y, 0.98 / size.x, 1.1 / size.z), stone = marble(k);
      for (const m of meshes) {
        if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        hollows(m.geometry, size.y);
        m.material = stone; m.castShadow = m.receiveShadow = true;
      }
      root.scale.setScalar(k); root.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
      const turn = new THREE.Group(); turn.add(root);
      return { turn, sign, wide: Math.max(size.x, size.z * 0.9) * k, entry };
    });
    p.catch(() => cache.delete(entry.id));
    cache.set(entry.id, p);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
  }
  return cache.get(entry.id);
}

function room(renderer) {
  const s = new THREE.Scene(), wall = (c, x, y, z, w, h, i = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new THREE.Color(0x1d1210);
  wall(0xfff1dc, -4, 5, 3, 4, 3, 7); wall(0xc9d6e6, 6, 2, 1, 2, 5, 1.6); wall(0xffe0b8, 0, 3, -6, 6, 2, 1.2); wall(0x6b2a22, 0, -5, 0, 12, 12, .6);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
}

export class Viewer {
  constructor(canvas, count = 1) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.r.setClearColor(0, 0); this.r.setScissorTest(true);
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 0.92;
    const env = room(this.r);
    this.views = Array.from({ length: count }, () => {
      const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.42;
      const key = new THREE.DirectionalLight(0xfff0dc, 2.9); key.position.set(-1.7, 2.35, 1.75); key.target.position.set(0, 0.5, 0);
      key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 3;
      Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 0.5, far: 6 });
      const fill = new THREE.DirectionalLight(0xbfd0e6, 0.28); fill.position.set(2.4, 0.9, 1.6);
      const rim = new THREE.DirectionalLight(0xffd9ae, 0.7); rim.position.set(1.4, 1.8, -2.2);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.04, 96), new THREE.MeshStandardMaterial({ color: 0x20302a, roughness: 0.32 }));
      post.position.y = -0.021; post.receiveShadow = true;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 1.2, 96), post.material); drum.position.y = -0.64; drum.receiveShadow = true;
      scene.add(key, key.target, fill, rim, post, drum);
      return { scene, cam: new THREE.PerspectiveCamera(22, 1, 0.1, 20), bust: null };
    });
    this.yaw = 0; this.pitch = 0; this.zoom = 1; this.t = 0; this.held = 0; this.spin = 0; this.running = false;
    this.drag();
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    calm.addEventListener("change", () => this.wake());
  }
  set(i, bust) {
    const v = this.views[i];
    if (v.bust) v.scene.remove(v.bust.turn);
    v.bust = bust;
    if (bust) v.scene.add(bust.turn);
    this.wake();
  }
  reset() { this.yaw = this.pitch = this.t = this.spin = this.held = 0; this.zoom = 1; this.wake(); }
  // One full slow turn, which shows the signature on the back.
  turnRound() { if (!calm.matches) { this.spin = 1; this.wake(); } }
  sign(on) { for (const v of this.views) if (v.bust?.sign) v.bust.sign.visible = on; this.wake(); }
  size() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.w = w; this.h = h; this.wake();
  }
  drag() {
    const c = this.canvas; const on = new Map(); let gap = 0;
    c.addEventListener("pointerdown", (e) => { on.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); this.spin = 0; });
    c.addEventListener("pointermove", (e) => {
      const p = on.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; on.set(e.pointerId, [e.clientX, e.clientY]);
      if (on.size === 2) { const [a, b] = [...on.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.scale(g / gap); gap = g; }
      else { this.yaw += dx * 0.009; this.pitch = Math.max(-0.35, Math.min(0.75, this.pitch + (e.pointerType === "touch" ? 0 : dy * 0.005))); }
      this.held = 2.5; this.wake();
    });
    const up = (e) => { on.delete(e.pointerId); gap = 0; };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.shiftKey) return; e.preventDefault(); this.scale(Math.exp(-(e.deltaY || e.deltaX) * 0.0015)); }, { passive: false });
  }
  scale(f) { this.zoom = Math.max(0.8, Math.min(3, this.zoom * f)); this.wake(); }
  wake() {
    if (this.running || document.hidden || this.seen === false) return;
    this.running = true; let last = performance.now();
    const step = (now) => {
      if (document.hidden || this.seen === false) { this.running = false; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      this.held = Math.max(0, this.held - dt);
      if (this.spin > 0) { this.spin = Math.max(0, this.spin - dt / 7); }
      else if (!this.held && !calm.matches) this.t += dt;
      this.draw();
      if (calm.matches && !this.held) { this.running = false; return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  angle() {
    const e = 1 - this.spin, whole = this.spin > 0 ? (e * e * (3 - 2 * e)) * Math.PI * 2 : 0;
    return this.yaw + Math.sin(this.t * 0.42) * 0.62 + whole;
  }
  // solo: the first bust has the whole canvas to itself (the winner of a knockout).
  draw(angle = this.angle()) {
    const n = this.solo ? 1 : this.views.length, w = this.w / n, h = this.h;
    this.r.setScissor(0, 0, this.w, h); this.r.setViewport(0, 0, this.w, h); this.r.clear();
    // Both busts are framed alike: by the wider of the two when the view is narrow (phones), else by height.
    const wide = Math.max(0.6, ...this.views.map((v) => (v.bust ? v.bust.wide * 1.04 : 0)));
    this.views.forEach((v, i) => {
      if (!v.bust) return;
      v.bust.turn.rotation.y = angle;
      const tan = Math.tan(v.cam.fov * Math.PI / 360), dist = Math.max(1.13 / 2 / tan, wide / 2 / (tan * (w / h))) / this.zoom + 0.22;
      const eye = 0.5 + (this.zoom > 1 ? Math.min(0.14, (this.zoom - 1) * 0.12) : 0);
      v.cam.aspect = w / h; v.cam.position.set(0, eye + Math.sin(this.pitch + 0.03) * dist, Math.cos(this.pitch + 0.03) * dist);
      v.cam.lookAt(0, eye - 0.035, 0); v.cam.updateProjectionMatrix();
      this.r.setViewport(i * w, 0, w, h); this.r.setScissor(i * w, 0, w, h); this.r.render(v.scene, v.cam);
    });
  }
}
