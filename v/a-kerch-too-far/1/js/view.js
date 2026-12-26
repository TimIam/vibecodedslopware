// Draws a World. Reads the simulation, never changes it.
import * as THREE from "three";
import { ARCH, ROAD, SHORE, SEABED, LINES } from "./sim.js";
const V3 = THREE.Vector3, C = (h) => new THREE.Color(h), rnd = Math.random;

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: false });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.5, 26000); this.shake = 0; this.time = 0;
    this.resize(); addEventListener("resize", () => this.resize());
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  reset(world) {
    this.scene?.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose(); }); });
    this.w = world; const s = this.scene = new THREE.Scene(), night = world.night; this.night = night;
    this.air = { color: night ? C(0x101d2b) : C(0xa9bccb), near: 200, far: night ? 9000 : 15000 }; s.fog = new THREE.Fog(this.air.color.clone(), this.air.near, this.air.far);
    this.r.toneMappingExposure = night ? 1.9 : 0.95;
    const sun = this.sunDir = new V3(night ? 0.45 : -0.5, night ? 0.42 : 0.55, night ? -0.75 : 0.5).normalize();
    s.add(new THREE.HemisphereLight(night ? 0x6f8fb5 : 0xdcebf7, night ? 0x141c22 : 0x6b7468, night ? 1.7 : 1.6));
    const key = new THREE.DirectionalLight(night ? 0xb9d0f2 : 0xfff0d8, night ? 2 : 2.8); key.position.copy(sun).multiplyScalar(1000); s.add(key);
    this.cube = new THREE.BoxGeometry(1, 1, 1); this.models = new Map(); this.flashes = [];
    this.sky(); this.water(); this.land(); this.bridge(); this.boomMeshes(); this.posts(); this.fx();
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb066, 0, 2600, 1.6); s.add(l); this.flashes.push(l); }
  }
  sky() {
    const night = this.night, m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: this.sunDir }, hz: { value: this.air.color }, top: { value: C(night ? 0x02060d : 0x3f6f9f) }, sc: { value: C(night ? 0xdfe9ff : 0xfff1d0) }, n: { value: night ? 1 : 0 } },
      vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}",
      fragmentShader: `varying vec3 d;uniform vec3 sun,hz,top,sc;uniform float n;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){vec3 v=normalize(d);float e=max(v.y,0.);vec3 c=mix(hz,top,pow(e,.45));float s=max(dot(v,sun),0.);c+=sc*(pow(s,8.)*(n>.5?.025:.1)+smoothstep(.9996,.99975,s)*(n>.5?1.6:6.));
      if(n>.5){vec3 g=floor(v*420.);float k=h(g);c+=step(.9982,k)*smoothstep(.02,.3,e)*(.25+.9*h(g+1.));}
      gl_FragColor=vec4(c,1.);#include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`.replace("1.);#include", "1.);\n#include") });
    const b = this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), m); b.frustumCulled = false; b.renderOrder = -10; this.scene.add(b);
  }
  water() {
    const W = this.w.waves, R = 150, S = 200, pos = [0, 0, 0], idx = [];
    for (let i = 1; i <= R; i++) { const r = 0.9 * i + 2 * (Math.exp(i / 17.5) - 1); for (let j = 0; j < S; j++) { const a = j / S * 6.28319; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j); for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const night = this.night;
    this.wu = { t: { value: 0 }, A: { value: W.map((w) => new THREE.Vector4(w.a, w.k, w.w, w.ph)) }, D: { value: W.map((w) => new THREE.Vector2(w.dx, w.dz)) }, sun: { value: this.sunDir }, hz: { value: this.air.color }, top: { value: C(night ? 0x1b3048 : 0x5f87ab) }, deep: { value: C(night ? 0x07191c : 0x1d4a4a) }, sc: { value: C(night ? 0xb9cdf0 : 0xfff0d0) }, far: { value: this.air.far }, sea: { value: this.w.sea }, fire: { value: new THREE.Vector4(0, 0, 0, 0) }, mur: { value: new THREE.Vector4(...C(night ? 0x06211f : 0x1c5450).toArray(), night ? 55 : 75) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.wu, side: THREE.DoubleSide, transparent: true, vertexShader: `uniform float t;uniform vec4 A[5];uniform vec2 D[5];varying vec3 p;varying float hh;
      void main(){vec4 w=modelMatrix*vec4(position,1.);float r=length(position.xz),h=0.;for(int i=0;i<5;i++)h+=A[i].x*sin(A[i].y*dot(D[i],w.xz)-A[i].z*t+A[i].w)*smoothstep(28./A[i].y,9./A[i].y,r);w.y=h;hh=h;p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float t,far,sea;uniform vec4 A[5];uniform vec2 D[5];uniform vec3 sun,hz,top,deep,sc;uniform vec4 fire,mur;varying vec3 p;varying float hh;
      float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec4 q=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5);return mix(mix(q.x,q.y,f.x),mix(q.z,q.w,f.x),f.y);}
      void main(){vec3 v=cameraPosition-p;float d=length(v);v/=d;vec2 g=vec2(0.);for(int i=0;i<5;i++)g+=D[i]*A[i].x*A[i].y*cos(A[i].y*dot(D[i],p.xz)-A[i].z*t+A[i].w);
      float k=1./(1.+d*.012),am=.10+.07*sea;vec2 e=vec2(.35,0.);for(int o=0;o<3;o++){float f=o==0?.55:o==1?1.7:.09;vec2 q=p.xz*f+vec2(t*.5,-t*.34)*(1.+float(o));float a=(o==2?1.6:k)*am*(o==1?.6:1.);g+=a*vec2(n2(q+e.xy)-n2(q-e.xy),n2(q+e.yx)-n2(q-e.yx))/.7;}
      vec3 n=normalize(vec3(-g.x,1.,-g.y));if(!gl_FrontFacing&&cameraPosition.y<p.y){float q=smoothstep(4.,mur.w,d);gl_FragColor=vec4(mix(mix(deep*2.4,hz,.25)*(.7+.6*n.x),mur.rgb,q),1.);
      #include <colorspace_fragment>
      return;}
      vec3 r=reflect(-v,n);r.y=abs(r.y);float F=.03+.97*pow(1.-max(dot(v,n),0.),5.);F=min(F,.75);vec3 c=mix(deep+vec3(.01,.03,.03)*max(hh,0.),mix(hz,top,pow(r.y,.5)),F);
      float s=max(dot(r,sun),0.);c+=sc*(pow(s,420.)*2.4+pow(s,40.)*.16)*(.4+F);float fo=smoothstep(.52,1.,hh*.7+n2(p.xz*.7+t*.2)*.75*sea*.5)*k*step(1.5,sea);c=mix(c,vec3(.6)*(sc*.5+hz),fo*.7);
      if(fire.w>0.){vec3 L=fire.xyz-p;float l=length(L);c+=vec3(1.,.5,.18)*fire.w*(pow(max(dot(r,L/l),0.),24.)*1.4+.12)/(1.+l*l*.0006);}
      c=mix(c,hz,smoothstep(150.,far,d));gl_FragColor=vec4(c,.965);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    this.sea = new THREE.Mesh(g, m); this.sea.frustumCulled = false; this.sea.renderOrder = 3; this.scene.add(this.sea);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(2 * SHORE + 200, 5000), new THREE.MeshStandardMaterial({ color: 0x4d5a4a, roughness: 1 })); bed.rotation.x = -Math.PI / 2; bed.position.y = SEABED; this.scene.add(bed);
  }
  land() {
    for (const e of [-1, 1]) { const g = new THREE.PlaneGeometry(5200, 12000, 90, 160); g.rotateX(-Math.PI / 2); const p = g.attributes.position, col = [], c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 2600, z = p.getZ(i), n = Math.sin(z * 0.0031 + e) * 0.5 + Math.sin(z * 0.011 + x * 0.004) * 0.28 + Math.sin(x * 0.017 - z * 0.007) * 0.2, edge = x + n * (45 + Math.min(520, Math.max(0, Math.abs(z) - 700) * 0.16)) - 14, h = edge < 0 ? -14 : Math.min(16, 1 + edge * 0.14) + Math.max(0, n + 0.4) * Math.min(60, x * 0.03);
        p.setXYZ(i, e * (SHORE + x), h, z); c.set(h < 3 ? 0x8f8468 : 0x59603f).multiplyScalar(0.8 + 0.4 * rnd()); col.push(c.r, c.g, c.b); }
      if (e < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); this.scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))); }
  }
  // ---------- bridge: boxes hung on the simulation's sticks ----------
  bridge() {
    const B = this.w.bridge, rows = this.rows = []; const STEEL = 0xdfe5e8, DECK = 0xa2a49f, CONC = 0xb9b5aa, ASPH = 0x4e5257, DARK = 0x6d757a;
    // on a stick: from t0..t1 along it, offset y,z, size h,w. free: a box fixed in the world
    const on = (part, st, t0, t1, y, z, h, w, c, o = {}) => rows.push({ part, st, t0, t1, y, z, h, w, c, ...o }), box = (part, x, y, z, l, h, w, c, o = {}) => rows.push({ part, box: [x, y, z, l, h, w], c, ...o });
    for (const p of B.parts) { const rail = p.line === "rail";
      if (p.box) { const big = p.kind === "archpier", yT = p.top, bw = rail ? 5 : 11; box(p, p.x, -4, p.z, p.box[0] * 2 + 5, 14, p.box[2] * 2 + 5, 0x99958a, { foot: 1 });
        if (big) for (const s of [-1, 1]) box(p, p.x, yT / 2 + 1, p.z + s * (rail ? 8 : 12), 6, yT - 1, 6, CONC, { stump: 1 }); else box(p, p.x, yT / 2 + 1, p.z, 3.4, yT - 2, bw, CONC, { stump: 1 });
        box(p, p.x, yT - 0.6, p.z, big ? 7 : 4.6, 3, big ? (rail ? 27 : 36) : rail ? 11 : 25, CONC); }
      else if (p.kind === "span") for (const h of p.halves) {
        on(p, h, 0, 1, -0.5, 0, 0.9, p.w * 2, rail ? DECK : ASPH); if (rail) { on(p, h, 0, 1, -2.4, 0, 3, 7, STEEL); for (const z of [-3.2, -1.7, 1.7, 3.2]) on(p, h, 0, 1, 0.12, z, 0.25, 0.14, 0x5d4b40); for (const s of [-1, 1]) on(p, h, 0, 1, 0.9, s * 6.3, 0.09, 0.09, DARK); }
        else { for (const s of [-1, 1]) { on(p, h, 0, 1, -2.4, s * 7, 3, 6, STEEL); on(p, h, 0, 1, 0.45, s * 13.3, 1, 0.35, CONC); on(p, h, 0.5, 0.504, 4.6, s * 1, 9, 0.18, DARK); } on(p, h, 0, 1, 0.45, 0, 1, 0.5, CONC); for (const s of [-10, -6.6, 6.6, 10]) on(p, h, 0.02, 0.98, 0, s, 0.12, 0.16, 0xc9c9bd); } }
      else if (p.kind === "rib") { const h = p.halves[0]; for (const s of [-1, 1]) on(p, h, 0, 1, 0, s * p.w, 3, 2.1, STEEL, { lean: s }); on(p, h, 0.02, 0.09, 0, 0, 1.2, p.w * 2, STEEL, { lean: 0 }); on(p, h, 0.52, 0.58, 0, 0, 1, p.w * 2, STEEL, { lean: 0 }); }
      else { const h = p.halves[0]; on(p, h, 0, 1, -0.5, 0, 0.9, p.w * 2, rail ? DECK : ASPH); for (const s of [-1, 1]) { on(p, h, 0, 1, -1.3, s * p.w, 2.4, 1, STEEL);
        if (rail) { on(p, h, 0, 1, 10.6, s * 7, 1, 0.8, STEEL); on(p, h, 0, 0.03, 5, s * 7, 11, 0.6, STEEL); on(p, h, 0, 1, 5, s * 7, 0.6, 0.6, STEEL, { diag: 10.2 }); } else on(p, h, 0, 1, 0.45, s * 13.3, 1, 0.35, CONC); }
        if (rail) { on(p, h, 0.5, 0.53, 10.6, 0, 0.6, 14, STEEL); for (const z of [-3.2, -1.7, 1.7, 3.2]) on(p, h, 0, 1, 0.12, z, 0.25, 0.14, 0x5d4b40); } else on(p, h, 0, 1, 0.45, 0, 1, 0.5, CONC); } }
    for (const l of ["rail", "road"]) { const a = B[l + "Arch"]; a.bays.forEach((b, i) => { if (!i) return; for (const s of [-1, 1]) rows.push({ part: b, hang: [a.nodes[i], b.n[0]], arch: a, s, w: b.w, c: STEEL }); }); }
    const m = this.bm = new THREE.InstancedMesh(this.cube, new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 }), rows.length); m.frustumCulled = false; this.scene.add(m); this.placeBridge(true); this.paintBridge();
    const lamp = []; for (const p of B.parts) if (p.kind === "span" && p.line === "road") lamp.push(p); this.lampParts = lamp;
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(lamp.length * 6), 3)); this.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ map: this.dot(), size: 16, color: 0xffb469, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lamps.visible = this.night; this.lamps.frustumCulled = false; this.scene.add(this.lamps); this.placeLamps();
  }
  placeBridge() {
    const M = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3(), P = new V3(), a = new V3(), b = new V3(), W = this.w;
    this.rows.forEach((r, i) => {
      if (r.box) { let [x, y, z, l, h, w] = r.box; if (r.part.down && !r.foot) { if (r.stump) { h = 5; y = 2; } else h = l = w = 0.001; } M.makeScale(l, h, w).setPosition(x, y, z); }
      else if (r.hang) { const gone = r.arch.down || r.part.down; a.set(...r.hang[0].p); b.set(...r.hang[1].p); a.z += r.s * (r.w * 0.8); b.z += r.s * r.w; const L = gone ? 0.001 : Math.max(0.01, a.y - b.y); M.makeScale(gone ? 0.001 : 0.3, L, gone ? 0.001 : 0.3).setPosition(a.x, (a.y + b.y) / 2, (a.z + b.z) / 2); }
      else { a.set(...r.st.a.p); b.set(...r.st.b.p); X.subVectors(b, a); const L = X.length() || 1; X.divideScalar(L); Z.set(0, 0, 1); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); let ln = L * (r.t1 - r.t0), h = r.h;
        P.copy(a).addScaledVector(X, L * (r.t0 + r.t1) / 2); let z = r.z; if (r.lean !== undefined) { const k = Math.max(0, Math.min(1, ((r.st.a.p[1] + r.st.b.p[1]) / 2 - 35) / 45)); z *= 1 - 0.35 * k; }
        P.addScaledVector(Y, r.y).addScaledVector(Z, z); if (r.diag) { const an = Math.atan2(r.diag, L) * (r.part.id % 2 ? 1 : -1); ln = Math.hypot(L, r.diag); const nx = X.clone().multiplyScalar(Math.cos(an)).addScaledVector(Y, Math.sin(an)); Y.crossVectors(Z, nx); X.copy(nx); }
        if (!r.st.on) { ln *= 0.55; } M.makeBasis(X.multiplyScalar(ln), Y.multiplyScalar(h), Z.multiplyScalar(r.w)).setPosition(P); }
      this.bm.setMatrixAt(i, M); }); this.bm.instanceMatrix.needsUpdate = true;
  }
  placeLamps() { const p = this.lamps.geometry.attributes.position; this.lampParts.forEach((s, i) => { s.halves.forEach((h, j) => { const a = h.a.p, b = h.b.p; p.setXYZ(i * 2 + j, (a[0] + b[0]) / 2, s.down || this.w.bridge.cut.road ? -500 : (a[1] + b[1]) / 2 + 9, a[2]); }); }); p.needsUpdate = true; }
  paintBridge() { const c = new THREE.Color(), soot = C(0x171412); this.rows.forEach((r, i) => { c.set(r.c).lerp(soot, Math.min(0.85, r.part.dmg * 0.75)); this.bm.setColorAt(i, c); }); this.bm.instanceColor.needsUpdate = true; }
  boomMeshes() {
    this.booms = this.w.booms.map((b) => { const n = b.whole.length, f = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.42, 2.6, 4, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: b.z === LINES.inner ? 0xd9571e : 0xe0a02a, roughness: 0.6, emissive: 0x331400 }), n * 2); f.frustumCulled = false;
      const t = document.createElement("canvas"); t.width = t.height = 64; const g = t.getContext("2d"); g.strokeStyle = "#eef4dd"; g.lineWidth = 9; g.strokeRect(0, 0, 64, 64); const tex = new THREE.CanvasTexture(t); tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 12), 3)); const uv = [], ix = []; for (let i = 0; i < n; i++) { uv.push(0, 0, 9, 0, 0, b.depth * 1.1, 9, b.depth * 1.1); const k = i * 4; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } pg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(ix);
      const net = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.75 })); net.frustumCulled = false; this.scene.add(f, net); return { b, f, net }; });
  }
  placeBooms() { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1), P = new V3(), W = this.w;
    for (const { b, f, net } of this.booms) { const np = net.geometry.attributes.position; for (let i = 0; i < b.whole.length; i++) { const a = b.n[i], c = b.n[i + 1], ang = Math.atan2(-(c.z - a.z), c.x - a.x), h0 = W.wave(a.x, a.z), h1 = W.wave(c.x, c.z), on = b.whole[i];
      for (let j = 0; j < 2; j++) { const t = 0.25 + j * 0.5, x = a.x + (c.x - a.x) * t, z = a.z + (c.z - a.z) * t; e.set(0, ang, Math.atan2(h1 - h0, 8)); P.set(x, on ? W.wave(x, z) + 0.12 : -60, z); f.setMatrixAt(i * 2 + j, M.compose(P, q.setFromEuler(e), one)); }
      const y = on ? 0 : -80; np.setXYZ(i * 4, a.x, h0 + y, a.z); np.setXYZ(i * 4 + 1, c.x, h1 + y, c.z); np.setXYZ(i * 4 + 2, a.x, h0 - b.depth + y, a.z); np.setXYZ(i * 4 + 3, c.x, h1 - b.depth + y, c.z); } f.instanceMatrix.needsUpdate = true; np.needsUpdate = true; } }
  mat(c, o = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.2, ...o }); }
  mk(list) { const g = new THREE.Group(); for (const [geo, c, p = [0, 0, 0], r = [0, 0, 0], o] of list) { const m = new THREE.Mesh(Array.isArray(geo) ? new THREE.BoxGeometry(...geo) : geo, this.mat(c, o)); m.position.set(...p); m.rotation.set(...r); g.add(m); } return g; }
  posts() {
    const W = this.w, G = 0x5b6650; this.postM = [];
    for (const b of W.barges) { const m = this.mk([[[b.L, 3.4, b.W], 0x5e3b30, [0, 0.9, 0]], [[b.L - 2, 0.5, b.W - 1.4], 0x47403a, [0, 2.7, 0]], [[4, 3, 4], 0x8a8f88, [-b.L / 2 + 4, 4, 0]]]); m.position.set(b.x, 0, b.z); this.scene.add(m); this.postM.push({ m, s: b, barge: 1 }); }
    for (const g of W.guns) { const base = g.boat ? this.mk([[[11, 1.6, 3.2], 0x67727a, [0, -1.1, 0]], [[3.4, 1.7, 2.2], 0x8b969c, [-1, 0.4, 0]], [[0.12, 3, 0.12], 0x444444, [-1, 2.4, 0]]]) : this.mk([[[2.2, 1, 2.2], 0x7d776a, [0, -0.7, 0]]]);
      const tur = this.mk(g.kind === "aa" ? [[[1.6, 1.3, 1.6], G, [0, 0.4, 0]], [[3, 0.14, 0.14], 0x2b2e2b, [1.6, 0.5, 0.6]], [[3, 0.14, 0.14], 0x2b2e2b, [1.6, 0.5, -0.6]], [[0.2, 1, 1.2], 0x99a08f, [-0.6, 1.5, 0]]] : [[[0.7, 0.6, 0.6], G, [0, 0.3, 0]], [[1.7, 0.1, 0.1], 0x2b2e2b, [0.9, 0.4, 0]]]); base.add(tur); base.position.set(...g.p); this.scene.add(base); this.postM.push({ m: base, tur, s: g }); }
    for (const s of W.sams) { const m = this.mk([[[9, 1.6, 3], G, [0, -0.6, 0]], [[2.4, 1.6, 2.8], G, [3.6, 0.8, 0]], [[3, 1.8, 2.2], 0x4d5945, [-1.5, 1.2, 0]], [[4, 0.5, 0.5], 0x3c4538, [-1.5, 2.6, 0.9], [0, 0, 0.6]], [[4, 0.5, 0.5], 0x3c4538, [-1.5, 2.6, -0.9], [0, 0, 0.6]], [[0.2, 1.6, 2.4], 0x99a08f, [-2.8, 3.4, 0]]]); m.position.set(...s.p); this.scene.add(m); this.postM.push({ m, s }); }
    for (const s of W.jam) { const m = this.mk([[[1.6, 1.6, 1.6], 0x6a7568], [[0.1, 4, 0.1], 0xaaaaaa, [0, 2.6, 0]], [[0.8, 0.8, 0.15], 0xcfd3c8, [0, 3, 0.3]], [[0.8, 0.8, 0.15], 0xcfd3c8, [0, 4, 0.3]]]); m.position.set(...s.p); this.scene.add(m); this.postM.push({ m, s }); }
    for (const s of W.gens) { const m = this.mk([[[1.6, 1.2, 1.2], 0x77766c]]); m.position.set(...s.p); this.scene.add(m); this.postM.push({ m, s }); }
    this.beams = []; if (W.level && this.night) for (const x of [-430, -118, 118, 430]) { const g = new THREE.ConeGeometry(26, 700, 20, 1, true); g.translate(0, -350, 0); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying float d;void main(){d=-position.z/700.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}".replace("-position", "abs(position)").replace("abs(position).z", "abs(position.z)"), fragmentShader: "varying float d;void main(){gl_FragColor=vec4(.75,.85,1.,.055*pow(1.-d,1.6));}" })); m.position.set(x, 38, 8); this.scene.add(m); this.beams.push(m); }
  }
  // ---------- craft ----------
  model(key) {
    const cyl = (a, b, l, n = 14) => new THREE.CylinderGeometry(a, b, l, n).rotateZ(-Math.PI / 2), cone = (r, l) => new THREE.ConeGeometry(r, l, 14).rotateZ(-Math.PI / 2);
    const hull = (L, B, H) => { const s = new THREE.Shape(); s.moveTo(-L / 2, -B / 2); s.lineTo(L * 0.2, -B / 2); s.quadraticCurveTo(L * 0.42, -B * 0.4, L / 2, 0); s.quadraticCurveTo(L * 0.42, B * 0.4, L * 0.2, B / 2); s.lineTo(-L / 2, B / 2); const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, steps: 3 }).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / H; p.setZ(i, p.getZ(i) * (1 + y * 0.45)); p.setX(i, p.getX(i) + y * 0.12 * L * Math.max(0, p.getX(i) / L)); p.setY(i, p.getY(i) + H * 0.55 + Math.max(0, p.getX(i) / L) * 0.25); } g.computeVertexNormals(); return g; };
    const g = this.night ? 0x59626a : 0x6b757b, d = 0x23282c;
    switch (key) {
      case "seababy": return this.mk([[hull(6, 2, 1.1), g], [[2.6, 0.35, 1.2], 0x495259, [-0.8, 0.75, 0]], [[0.5, 0.7, 0.4], d, [0.2, 1.2, 0]], [new THREE.SphereGeometry(0.2, 10, 8), 0x111111, [0.35, 1.65, 0]], [[0.9, 0.1, 0.7], 0xd6d9d6, [-1.6, 1, 0]], [[0.05, 1.2, 0.05], d, [-2.2, 1.4, 0.4]]]);
      case "magura": return this.mk([[hull(5.5, 1.5, 0.8), d], [[2, 0.22, 0.8], 0x343b40, [-0.6, 0.55, 0]], [[0.25, 0.5, 0.25], 0x111111, [0.1, 0.8, 0]], [[0.6, 0.08, 0.5], 0xd6d9d6, [-1.4, 0.7, 0]]]);
      case "sub": return this.mk([[cyl(0.6, 0.6, 5), 0x3c4a4d], [new THREE.SphereGeometry(0.6, 14, 10), 0x3c4a4d, [2.5, 0, 0]], [cone(0.6, 1.4).rotateY(Math.PI), 0x323d40, [-3.2, 0, 0]], [[0.8, 0.1, 2.2], d, [-2.6, 0, 0]], [[0.8, 1.8, 0.1], d, [-2.6, 0.2, 0]], [[0.08, 1.4, 0.08], d, [0.4, 1.2, 0]]]);
      case "storm": return this.mk([[[4, 0.55, 0.62], 0x9aa39a], [cone(0.36, 1.1), 0x858f86, [2.5, 0, 0]], [[0.8, 0.06, 3], 0x8b958c, [0, 0.2, 0]], [[0.6, 0.6, 0.05], 0x8b958c, [-1.9, 0.1, 0.4]], [[0.6, 0.6, 0.05], 0x8b958c, [-1.9, 0.1, -0.4]]]);
      case "neptune": return this.mk([[cyl(0.19, 0.19, 4.4), 0xd4d7d2], [cone(0.19, 0.6), 0x4d5357, [2.5, 0, 0]], [[0.6, 0.04, 1.3], 0xb9beb9, [0, 0, 0]], [[0.6, 1.3, 0.04], 0xb9beb9], [[0.35, 0.04, 0.8], 0xb9beb9, [-1.9, 0, 0]]]);
      case "flamingo": return this.mk([[cyl(0.5, 0.45, 10.6), 0x4a5148], [cone(0.5, 1.6), 0x3b413a, [6.1, 0, 0]], [[1.5, 0.12, 6], 0x565e53, [0.4, 0, 0]], [cyl(0.42, 0.36, 3.4), 0x2f342e, [-3.6, 0.95, 0]], [[1.1, 1.5, 0.08], 0x565e53, [-4.6, 0.6, 0]], [[1, 0.08, 2.4], 0x565e53, [-4.8, 0, 0]]]);
      case "atacms": return this.mk([[cyl(0.3, 0.3, 3), 0x8c9076], [cone(0.3, 1.2), 0x6d705c, [2.1, 0, 0]], [[0.6, 0.05, 1.5], 0x6d705c, [-1.3, 0, 0]], [[0.6, 1.5, 0.05], 0x6d705c, [-1.3, 0, 0]]]);
      case "liutyi": { const m = this.mk([[[2.8, 0.5, 0.5], 0xa6aca4], [cone(0.27, 0.6), 0xa6aca4, [1.7, 0, 0]], [[0.7, 0.07, 6.7], 0xb8beb5, [0.1, 0.3, 0]], [[2.4, 0.08, 0.08], 0x9da39b, [-1.6, 0.3, 0.9]], [[2.4, 0.08, 0.08], 0x9da39b, [-1.6, 0.3, -0.9]], [[0.4, 0.06, 2], 0xb8beb5, [-2.7, 0.7, 0]]]); m.props = [this.prop(m, 0.8, [-1.5, 0.05, 0], 1)]; return m; }
      case "vampire": case "fpv": { const big = key === "vampire", R = big ? 0.95 : 0.17, n = big ? 6 : 4, m = this.mk([[[big ? 0.7 : 0.2, big ? 0.3 : 0.06, big ? 0.6 : 0.08], d], [[big ? 0.5 : 0.24, big ? 0.3 : 0.08, big ? 0.3 : 0.08], big ? 0x55604a : 0x7a6a3c, [big ? 0 : 0.08, big ? -0.35 : -0.08, 0]]]); m.props = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, arm = new THREE.Mesh(new THREE.BoxGeometry(R, big ? 0.05 : 0.015, big ? 0.05 : 0.025), this.mat(0x1c2022)); arm.position.set(x / 2, 0, z / 2); arm.rotation.y = -a; m.add(arm); m.props.push(this.prop(m, big ? 0.42 : 0.075, [x, big ? 0.1 : 0.03, z], 0)); } if (!big) m.scale.setScalar(1.6); return m; }
    }
  }
  prop(m, r, p, side) { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color: 0x99a2a8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })); o.position.set(...p); if (side) o.rotation.y = Math.PI / 2; else o.rotation.x = -Math.PI / 2; m.add(o); return o; }
  // ---------- particles ----------
  dot() { if (this._dot) return this._dot; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.35, "rgba(255,255,255,.55)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.dispose = () => {}; return this._dot = t; }
  fx() {
    const sys = (N, add) => { const g = new THREE.BufferGeometry(); for (const [n, k] of [["position", 3], ["col", 4], ["size", 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.ShaderMaterial({ uniforms: { h: { value: innerHeight }, hz: { value: this.air.color }, far: { value: this.air.far } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: "attribute vec4 col;attribute float size;varying vec4 c;varying float d,sd;uniform float h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);c=col;d=-p.z;sd=fract(col.r*91.7+size*.013)*40.+floor(position.x*.05)*3.1;gl_PointSize=min(1400.,size*h*projectionMatrix[1][1]/max(.5,-p.z));gl_Position=projectionMatrix*p;c.a*=smoothstep(.5,6.,d);}",
        fragmentShader: `varying vec4 c;varying float d,sd;uniform vec3 hz;uniform float far;float vn(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec4 q=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*4375.5);return mix(mix(q.x,q.y,f.x),mix(q.z,q.w,f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;if(r>1.)discard;float a=pow(1.-r,${add ? "1.8" : "1.1"});vec3 k=c.rgb;${add ? "a*=.55+.9*vn(p*5.+sd);" : "float n=vn(p*4.+sd)*.6+vn(p*9.+sd*2.)*.4;a*=smoothstep(.12,.62,n+(1.-r)*.45);k*=(.62-p.y*.75)*(.6+.8*n);k=mix(k,hz,smoothstep(300.,far,d));"}gl_FragColor=vec4(k,c.a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
      const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = add ? 6 : 5; this.scene.add(o); return { N, o, g, p: [] }; };
    this.smoke = sys(3000, false); this.fire = sys(1800, true);
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(900 * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(900 * 6), 3)); this.tracer = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    this.aimRing = new THREE.Group(); for (const r of [10, 11.2, 1.5]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.6, r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 9; this.aimRing.add(m); } this.aimRing.visible = false; this.scene.add(this.aimRing);
  }
  add(sys, p, v, o) { if (sys.p.length >= sys.N) sys.p.shift(); sys.p.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], t: 0, L: 1, s0: 1, s1: 2, c: [1, 1, 1], a: 1, g: 0, k: 0.5, ...o }); }
  puff(p, n, sp, o, sys = this.smoke) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, e = rnd() * 2 - 1, q = Math.sqrt(1 - e * e), s = sp * (0.3 + rnd() * 0.7); this.add(sys, p, [Math.cos(a) * q * s, Math.abs(e) * s, Math.sin(a) * q * s], { ...o, L: o.L * (0.7 + rnd() * 0.6), s1: o.s1 * (0.7 + rnd() * 0.6) }); } }
  flash(p, W) { const l = this.flashes.reduce((a, b) => a.intensity < b.intensity ? a : b); l.position.set(p[0], Math.max(3, p[1] + 3), p[2]); l.intensity = 9000 * Math.cbrt(W) * (this.night ? 1 : 0.5); this.wu.fire.value.set(p[0], Math.max(4, p[1]), p[2], Math.min(5, 0.4 * Math.cbrt(W))); }
  event(e) {
    const q = this.night ? 0.55 : 1, white = [0.75 * q, 0.82 * q, 0.86 * q];
    if (e.type === "blast") { const s = Math.cbrt(e.W), d = Math.hypot(e.p[0] - this.cam.position.x, e.p[1] - this.cam.position.y, e.p[2] - this.cam.position.z); this.quake = { at: this.time + d / 343, k: Math.min(2.5, s * 40 / (d + 30)) }; if (!e.deep) { this.flash(e.p, e.W); this.puff(e.p, 16 + s * 4, s * 5, { L: 0.55, s0: s * 0.8, s1: s * 2.6, c: [3, 1.5, 0.5], a: 0.85, k: 3 }, this.fire); this.puff(e.p, 10 + s * 3, s * 9, { L: 1.4, s0: 0.35, s1: 0.1, c: [3, 1.3, 0.4], a: 1, g: 9.8, k: 0.3 }, this.fire); this.puff(e.p, 16 + s * 6, s * 4, { L: 7 + s * 0.6, s0: s * 0.7, s1: s * 2.7, c: [0.13, 0.12, 0.115], a: 0.8, k: 1.1, up: 2 }); }
      if (e.wet) { const h = s * (e.deep ? 4.6 : 3.4); for (let i = 0; i < 30 + s * 12; i++) { const a = rnd() * 6.283, o = rnd() * s * 0.45, u = 0.35 + rnd() * 0.75; this.add(this.smoke, [e.p[0] + Math.cos(a) * o, 0, e.p[2] + Math.sin(a) * o], [Math.cos(a) * s * 0.6 * rnd(), Math.sqrt(2 * 9.8 * h * u) * 1.15, Math.sin(a) * s * 0.6 * rnd()], { L: 3 + rnd() * 3, s0: s * 0.25, s1: s * 1.1, c: white, a: 0.75, g: 9.8, k: 0.1, wet: 1 }); } this.puff([e.p[0], 0.5, e.p[2]], 26, s * 4, { L: 3.5, s0: s * 0.4, s1: s * 2, c: white, a: 0.5, k: 1.2, flat: 1 }); }
      this.dirty = 1; }
    else if (e.type === "burst") { this.flash(e.p, e.W); this.puff(e.p, 14, 22, { L: 0.35, s0: 2, s1: 7, c: [3, 1.9, 0.9], a: 1, k: 4 }, this.fire); this.puff(e.p, 10, 9, { L: 5, s0: 3, s1: 12, c: [0.2, 0.2, 0.21], a: 0.6, k: 1.5 }); }
    else if (e.type === "flak") { this.puff(e.p, 1, 0, { L: 0.2, s0: 2, s1: 3, c: [2, 1.4, 0.7], a: 1 }, this.fire); this.puff(e.p, 1, 0, { L: 2.4, s0: 1, s1: 4, c: [0.15, 0.15, 0.15], a: 0.5 }); }
    else if (e.type === "splash") for (let i = 0; i < 6 + e.size * 2; i++) this.add(this.smoke, e.p, [(rnd() - 0.5) * e.size * 0.5, rnd() * e.size * 1.3, (rnd() - 0.5) * e.size * 0.5], { L: 1.6 + rnd(), s0: e.size * 0.15, s1: e.size * 0.6, c: white, a: 0.6, g: 9.8, wet: 1 });
    else if (e.type === "plip") this.add(this.smoke, e.p, [0, 5 + rnd() * 3, 0], { L: 0.7, s0: 0.5, s1: 1.8, c: white, a: 0.7, g: 9.8, wet: 1 });
    else if (e.type === "hit") this.puff(e.p, 5, 9, { L: 0.4, s0: 0.25, s1: 0.1, c: [3, 2, 0.9], a: 1, g: 9 }, this.fire);
    else if (e.type === "wreck" || e.type === "kill" || e.type === "sunk") { this.flash(e.p, 6); this.puff(e.p, 14, 8, { L: 0.8, s0: 1, s1: 4, c: [3, 1.3, 0.4], a: 0.9, k: 2 }, this.fire); this.puff(e.p, 14, 4, { L: 9, s0: 1.5, s1: 9, c: [0.06, 0.06, 0.06], a: 0.7, up: 3, k: 1 }); }
    else if (e.type === "sam") { this.flash(e.p, 20); this.puff(e.p, 20, 10, { L: 5, s0: 2, s1: 10, c: [0.5 * q, 0.5 * q, 0.5 * q], a: 0.6, k: 1.2 }); }
    else if (e.type === "shot" && rnd() < 0.5) this.add(this.fire, e.p, [0, 0, 0], { L: 0.06, s0: e.aa ? 3 : 1.6, s1: 1, c: [3, 2.1, 1], a: 1 });
    else if (e.type === "slam") this.puff(e.p, 14, 6, { L: 1, s0: 0.5, s1: 2.6, c: white, a: 0.5, g: 9.8, k: 0.8 });
    else if (e.type === "fail" || e.type === "cut") { this.dirty = 1; const p = e.p; if (p) this.puff(p, 26, 6, { L: 6, s0: 3, s1: 13, c: [0.3 * q, 0.29 * q, 0.27 * q], a: 0.5, k: 0.8 }); if (e.part) (this.burn ??= []).push({ part: e.part, t: 45 }); }
  }
  simPuffs(dt) { // upload both particle systems; the smoke screen comes straight from the simulation
    const wx = this.w.wind[0], wz = this.w.wind[2], q = this.night ? 0.42 : 0.85;
    for (const S of [this.smoke, this.fire]) { const P = S.g.attributes.position.array, K = S.g.attributes.col.array, Z = S.g.attributes.size.array; let n = 0;
      if (S === this.smoke) for (const b of this.w.puffs) for (let i = 0; i < 3 && n < S.N; i++) { const a = b.s * 40 + i * 2.1; P[n * 3] = b.p[0] + Math.cos(a) * b.r * 0.45; P[n * 3 + 1] = b.p[1] + (0.2 + Math.sin(a * 3) * 0.35) * b.r; P[n * 3 + 2] = b.p[2] + Math.sin(a) * b.r * 0.45; K.set([0.62 * q, 0.65 * q, 0.67 * q, 0.62 * b.o], n * 4); Z[n] = b.r * 2; n++; }
      let j = 0; for (const p of S.p) { p.t += dt; if (p.t >= p.L || (p.wet && p.y < -0.5 && p.vy < 0)) continue; S.p[j++] = p; const f = Math.exp(-p.k * dt); p.vx = wx * 0.7 + (p.vx - wx * 0.7) * f; p.vz = wz * 0.7 + (p.vz - wz * 0.7) * f; p.vy = (p.up || 0) + (p.vy - (p.up || 0)) * f - p.g * dt; if (p.flat) p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (n >= S.N) continue; const u = p.t / p.L; P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; K[n * 4] = p.c[0]; K[n * 4 + 1] = p.c[1]; K[n * 4 + 2] = p.c[2]; K[n * 4 + 3] = p.a * (1 - u) * Math.min(1, u * 12 + 0.3); Z[n] = p.s0 + (p.s1 - p.s0) * Math.sqrt(u); n++; }
      S.p.length = j; for (const a of ["position", "col", "size"]) S.g.attributes[a].needsUpdate = true; S.g.setDrawRange(0, n); S.o.material.uniforms.h.value = this.r.domElement.height; }
  }
  frame(dt, me, mode, orbit) {
    const W = this.w, s = this.scene; this.time += dt; this.wu.t.value = W.t; const fade = Math.exp(-dt * 5); for (const l of this.flashes) l.intensity *= fade; this.wu.fire.value.w *= fade;
    if (W.bridge.live || this.dirty) { this.placeBridge(); this.placeLamps(); this.paintBridge(); this.dirty = 0; } this.placeBooms();
    for (const b of this.burn || []) { b.t -= dt; if (rnd() < dt * 9) { const p = b.part.halves ? b.part.halves[0].b.p : [b.part.x, 5, b.part.z]; if (p[1] > 0) this.add(this.smoke, [p[0] + rnd() * 4 - 2, p[1], p[2] + rnd() * 10 - 5], [0, 2, 0], { L: 9, s0: 2, s1: 14, c: [0.05, 0.05, 0.05], a: 0.55, up: 4 }); } } if (this.burn) this.burn = this.burn.filter((b) => b.t > 0);
    for (const o of this.postM) { const g = o.s; if (o.barge) { if (g.dmg >= 1) { o.m.position.y = Math.max(-9, o.m.position.y - dt * 1.2); o.m.rotation.z = Math.min(0.2, o.m.rotation.z + dt * 0.03); } else o.m.position.y = W.wave(g.x, g.z) * 0.3; }
      else { if (g.boat) { o.m.position.set(...g.p); o.m.rotation.y = g.boat.dir > 0 ? 0 : Math.PI; if (g.hp <= 0) o.m.rotation.x = Math.min(1.2, o.m.rotation.x + dt * 0.2); else if (rnd() < dt * 12) this.add(this.smoke, [g.p[0] - g.boat.dir * 5, 0.2, g.p[2]], [0, 0.6, 0], { L: 2.5, s0: 0.8, s1: 3, c: [0.4, 0.45, 0.5], a: 0.4 }); } else if (g.hp <= 0) o.m.visible = false; if (o.tur) { o.tur.rotation.y = -g.az - o.m.rotation.y; o.tur.rotation.z = g.el; } } }
    this.beams.forEach((b, i) => { const g = W.guns.find((g) => g.tgt && Math.abs(g.p[0] - b.position.x) < 150); let y, x; if (g) { const d = [g.tgt.p[0] - b.position.x, g.tgt.p[1] - 38, g.tgt.p[2] - 8]; y = Math.atan2(d[0], d[2]); x = -Math.atan2(d[1], Math.hypot(d[0], d[2])); } else { y = Math.sin(W.t * 0.13 + i * 1.7) * 0.8; x = 0.07; } b.rotation.order = "YXZ"; b.rotation.y += (y - b.rotation.y) * dt * 2; b.rotation.x += (x - b.rotation.x) * dt * 2; b.visible = !W.bridge.cut.rail || i % 2; });
    const white = this.night ? [0.42, 0.48, 0.52] : [0.85, 0.9, 0.92];
    for (const v of W.vehicles) { let m = this.models.get(v); if (!v.alive || v.delay > 0) { if (m) { s.remove(m); this.models.delete(v); } continue; } if (!m) { m = this.model(v.key); s.add(m); this.models.set(v, m); }
      m.position.set(...v.p); m.quaternion.set(...v.q); m.visible = !(v === me && mode === "nose"); m.props?.forEach((p) => p.rotation.z += dt * 40);
      if (v.a.type === "boat") { if (v.wet > 0.05 && Math.abs(v.speed) > 2) { const n = Math.min(3, Math.ceil(v.speed * dt * 1.2)); for (let i = 0; i < n; i++) { const side = rnd() < 0.5 ? -1 : 1, f = new V3(1, 0, 0).applyQuaternion(m.quaternion), rt = new V3(0, 0, 1).applyQuaternion(m.quaternion), k = rnd(); this.add(this.smoke, [v.p[0] + f.x * (k - 0.5) * 4, v.p[1] - 0.1, v.p[2] + f.z * (k - 0.5) * 4], [v.v[0] * 0.45 + rt.x * side * (2 + rnd() * 3), 1 + rnd() * 2.6, v.v[2] * 0.45 + rt.z * side * (2 + rnd() * 3)], { L: 0.9, s0: 0.3, s1: 1.7, c: white, a: 0.7, g: 9, wet: 1 }); this.add(this.smoke, [v.p[0] - f.x * 3, 0.1, v.p[2] - f.z * 3], [rt.x * side * 0.6, 0.15, rt.z * side * 0.6], { L: 6, s0: 1.1, s1: 4.2, c: white, a: 0.62 }); } } }
      else if (v.a.type === "ballistic" && v.p[1] < 9000 && rnd() < dt * 60) this.add(this.fire, v.p, [0, 0, 0], { L: 0.4, s0: 1.4, s1: 0.5, c: [2, 0.9, 0.4], a: 0.7 }); }
    for (const [v, m] of this.models) if (!W.vehicles.includes(v)) { s.remove(m); this.models.delete(v); }
    for (const m of W.missiles) { if (m.boost) { this.add(this.fire, m.p, [0, 0, 0], { L: 0.12, s0: 5, s1: 2, c: [3, 2.2, 1.2], a: 1 }); const k = m.last_ || m.p, n = 3; for (let i = 0; i < n; i++) this.add(this.smoke, m.p.map((q, j) => q + (k[j] - q) * i / n), [0, 0, 0], { L: 7, s0: 1.4, s1: 6, c: [0.5 * white[0], 0.5 * white[1], 0.5 * white[2]], a: 0.5 }); } else this.add(this.fire, m.p, [0, 0, 0], { L: 0.08, s0: 1.6, s1: 1, c: [2, 1.2, 0.7], a: 0.8 }); m.last_ = [...m.p]; }
    const tp = this.tracer.geometry.attributes.position.array, tc = this.tracer.geometry.attributes.color.array; let n = 0; for (const b of W.shells) { if (n >= 900) break; const L = 0.014, c = b.aa ? [2.4, 0.7, 0.35] : [0.6, 2, 0.7]; for (let i = 0; i < 3; i++) { tp[n * 6 + i] = b.p[i]; tp[n * 6 + 3 + i] = b.p[i] - b.v[i] * L; tc[n * 6 + i] = c[i]; tc[n * 6 + 3 + i] = 0; } n++; } this.tracer.geometry.setDrawRange(0, n * 2); this.tracer.geometry.attributes.position.needsUpdate = this.tracer.geometry.attributes.color.needsUpdate = true;
    for (const b of W.bombs) this.add(this.smoke, b.p, [0, 0, 0], { L: 0.1, s0: 0.7, s1: 0.7, c: [0.02, 0.02, 0.02], a: 1 });
    this.simPuffs(dt); this.camera(dt, me, mode, orbit);
    const c = this.cam.position, under = c.y < W.wave(c.x, c.z); if (under) { s.fog.color.set(this.night ? 0x06211f : 0x1c5450); s.fog.near = 2; s.fog.far = this.night ? 55 : 75; } else { s.fog.color.copy(this.air.color); s.fog.near = this.air.near; s.fog.far = this.air.far; }
    s.background = under ? s.fog.color : null; this.skyMesh.visible = !under; this.under = under; for (const q of this.booms) q.net.renderOrder = under ? 4 : 0; /* the sea paints over the net otherwise */ this.sea.position.set(c.x, 0, c.z); this.r.render(s, this.cam);
  }
  camera(dt, v, mode, o) {
    const c = this.cam, W = this.w; if (this.quake && this.time > this.quake.at) { this.shake = Math.max(this.shake, this.quake.k); this.quake = null; } this.shake *= Math.exp(-dt * 3); let fov = 60;
    if (o) { const a = o.a + this.time * (o.spin ?? 0.07); const goal = new V3(o.p[0] + Math.sin(a) * o.r, Math.max(2.5, o.p[1] + o.h), o.p[2] + Math.cos(a) * o.r); c.position.lerp(goal, o.snap ? 1 : 1 - Math.exp(-dt * 1.8)); c.up.set(0, 1, 0); this.look = this.look || new V3(); this.look.lerp(new V3(...o.p), o.snap ? 1 : 1 - Math.exp(-dt * 4)); c.lookAt(this.look); }
    else if (v) { const t = v.a.type, q = new THREE.Quaternion(...v.q), f = new V3(1, 0, 0).applyQuaternion(q), p = new V3(...v.p), H = Math.atan2(f.x, -f.z);
      if (mode === "nose") { const up = new V3(0, 1, 0).applyQuaternion(q), k = t === "quad" ? 0.2 : v.a.L * 0.5; c.position.copy(p).addScaledVector(f, t === "boat" ? 0.4 : k).addScaledVector(up, t === "boat" ? 1.7 : 0.1); if (t === "quad") f.addScaledVector(up, v.key === "vampire" ? -0.9 : 0.35); c.up.copy(up); this.look = c.position.clone().addScaledVector(f, 50); c.lookAt(this.look); fov = t === "quad" ? 88 : t === "boat" ? 70 : 52; }
      else { const D = { boat: [13, 4.2], sub: [15, 4], wing: [v.a.L * 3 + 8, v.a.L * 0.7 + 2], ballistic: [26, 9], quad: [v.key === "fpv" ? 3.2 : 9, v.key === "fpv" ? 1.1 : 4] }[t], h = t === "quad" ? v.hdg : H; if (this.chaseOf !== v) { this.chaseOf = v; this.ch = h; } let d = h - this.ch; d -= Math.round(d / 6.2832) * 6.2832; this.ch += d * (1 - Math.exp(-dt * 3.5));
        const vert = t === "ballistic" ? new V3(...v.v).normalize() : new V3(Math.sin(this.ch), 0, -Math.cos(this.ch)); c.position.copy(p).addScaledVector(vert, -D[0]); c.position.y += D[1]; if (t !== "sub") c.position.y = Math.max(c.position.y, W.wave(c.position.x, c.position.z) + 0.8); c.up.set(0, 1, 0); this.look = p.clone().addScaledVector(vert, t === "ballistic" ? 80 : D[0] * 1.4); this.look.y += t === "ballistic" ? 0 : D[1] * 0.35; c.lookAt(this.look); fov = t === "wing" ? 66 : 62; } }
    if (this.shake > 0.01) { c.position.x += (rnd() - 0.5) * this.shake; c.position.y += (rnd() - 0.5) * this.shake; c.rotateZ((rnd() - 0.5) * this.shake * 0.02); }
    const near = c.position.y > 250 ? 6 : 0.5; if (c.near !== near) { c.near = near; c.updateProjectionMatrix(); }
    if (Math.abs(c.fov - fov) > 0.1) { c.fov += (fov - c.fov) * Math.min(1, dt * 6); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  project(p) { const v = new V3(...p).project(this.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, ok: v.z < 1 && v.z > -1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 }; }
}
