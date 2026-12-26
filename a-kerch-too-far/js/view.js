// Draws a World. Reads the simulation, never changes it. The parts: scenery (sky, land), water, bridge, models, fx, post.
import * as THREE from "three";
import { LINES, SHORE } from "./sim.js";
import { Post } from "./post.js";
import { Water } from "./water.js";
import { BridgeMesh } from "./bridge.js";
import { Fx } from "./fx.js";
import { sky, environment, land, ground } from "./scenery.js";
import { craft, DEF } from "./models.js";
const V3 = THREE.Vector3, C = (h) => new THREE.Color(h), rnd = Math.random;
const SHADOW = 190; // half the width of the square, in metres, that casts shadows

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.5, 26000); this.shake = 0; this.time = 0; this.clock = { value: 0 };
    this.post = new Post(r); this.foamRT = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }); this.mirrorRT = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.deckTex = new THREE.DataTexture(new Uint8Array(1024), 512, 2, THREE.RedFormat); this.deckTex.unpackAlignment = 1;
    this.q = matchMedia("(pointer:coarse)").matches ? 1 : 3; this.slow = 0; // 3 everything, 2 fewer pixels, 1 no mirror or shadows, 0 no glow either
    this.resize(); addEventListener("resize", () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, [0.8, 1, 1.15, 1.75][this.q]); this.r.setPixelRatio(k); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const W = Math.round(w * k), H = Math.round(h * k); this.post.size(W, H, this.q > 1 ? 4 : this.q ? 2 : 0); this.pixH = H; const m = Math.min(0.5, 960 / W); this.mirrorRT.setSize(Math.round(W * m), Math.round(H * m));
  }
  pace(dt) { // drop a quality step when the picture has been slow for a while; hidden tabs don't count
    if (document.hidden || dt > 0.3 || !this.q) return; this.slow = Math.max(0, this.slow + (dt > 1 / 38 ? dt : -dt * 1.5)); if (this.slow > 2.5) { this.slow = 0; this.q--; this.resize(); if (this.key) this.key.castShadow = this.q > 1; }
  }
  reset(world) {
    this.scene?.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { if (m?.map !== this._dot) m?.map?.dispose(); m?.dispose(); }); }); this.key?.dispose(); this.env?.dispose();
    this.w = world; const s = this.scene = new THREE.Scene(), night = world.night; this.night = night;
    this.air = { color: night ? C(0x0c1724) : C(0xa9c3d6), near: 200, far: night ? 9000 : 15000 }; s.fog = new THREE.Fog(this.air.color.clone(), this.air.near, this.air.far);
    this.r.toneMappingExposure = night ? 2.35 : 0.98;
    const sun = this.sunDir = new V3(night ? 0.42 : -0.74, night ? 0.4 : 0.42, night ? -0.8 : -0.16).normalize();
    this.skyU = { sun: { value: sun }, hz: { value: this.air.color }, top: { value: C(night ? 0x02050c : 0x1f5fa8) }, sc: { value: night ? C(0x9db4d6) : C(0xffe2b4).multiplyScalar(1.5) }, warm: { value: C(0xf0c493) }, night: { value: night ? 1 : 0 } };
    s.add(new THREE.HemisphereLight(night ? 0x4f6d94 : 0xbcd6ee, night ? 0x0c1417 : 0x3f5a58, night ? 1.35 : 0.7));
    const key = this.key = new THREE.DirectionalLight(night ? 0x9fbbe6 : 0xffecd0, night ? 1.9 : 4.2); key.castShadow = this.q > 1; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 10, far: 1500 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.35; s.add(key, key.target);
    this.models = new Map(); this.flashes = []; this.skyMesh = sky(this); this.env = environment(this); s.environment = this.env.texture; s.environmentIntensity = night ? 1.5 : 0.62;
    this.water = new Water(this); for (const o of land(this)) s.add(o); this.bridge = new BridgeMesh(this); this.boomMeshes(); this.posts(); this.fx = new Fx(this); this.motes();
    this.aimRing = new THREE.Group(); for (const r of [10, 11.2, 1.5]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.6, r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 9; this.aimRing.add(m); } this.aimRing.visible = false; s.add(this.aimRing);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffa355, 0, 2600, 1.6); s.add(l); this.flashes.push(l); }
  }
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
  posts() {
    const W = this.w; this.postM = []; const put = (m, s, o = {}) => { m.position.set(...(s.p || [s.x, 0, s.z])); this.scene.add(m); this.postM.push({ m, s, ...o }); return m; };
    for (const b of W.barges) put(DEF.barge(b), b, { barge: 1 });
    for (const g of W.guns) { const base = g.boat ? DEF.boat() : DEF.nest(), tur = DEF[g.kind](); base.add(tur); if (g.boat) tur.position.set(2.2, 0.35, 0); put(base, g, { tur }); }
    for (const s of W.sams) { const m = put(DEF.sam(), s); if (Math.abs(s.p[0]) > SHORE) m.position.y = ground(Math.sign(s.p[0]), Math.abs(s.p[0]) - SHORE, s.p[2]) + 1.5; }
    for (const s of W.jam) put(DEF.jam(), s); for (const s of W.gens) put(DEF.gen(), s);
    this.beams = []; if (W.level && this.night) for (const x of [-430, -118, 118, 430]) { const g = new THREE.ConeGeometry(26, 700, 32, 1, true); g.translate(0, -350, 0); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: this.clock }, vertexShader: "varying float d;varying vec3 n,e;void main(){d=abs(position.z)/700.;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}", fragmentShader: "varying float d;varying vec3 n,e;uniform float t;void main(){float f=clamp(abs(dot(normalize(n),normalize(e))),0.,1.);gl_FragColor=vec4(vec3(.75,.88,1.)*.5*pow(f,2.2)*(pow(clamp(1.-d,0.,1.),2.2)*.5+.9*exp(-d*22.)),1.);}" })); m.position.set(x, 38, 8);
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot(), color: C(0xcfe2ff).multiplyScalar(4), blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.setScalar(5); m.add(h); this.scene.add(m); this.beams.push(m); }
  }
  motes() { const n = 500, p = new Float32Array(n * 3).map(() => rnd()), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); this.mote = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.clock, c: { value: C(this.night ? 0x3f6a5c : 0xa9d6bd) } }, vertexShader: "uniform float t;varying float a;void main(){vec3 q=mod(position*24.+vec3(t*.2,-t*.05,t*.13)-cameraPosition,24.)-12.;vec4 p=viewMatrix*vec4(cameraPosition+q,1.);a=smoothstep(12.,5.,length(q))*step(cameraPosition.y+q.y,-.3);gl_PointSize=clamp(26./-p.z,1.,5.);gl_Position=projectionMatrix*p;}", fragmentShader: "varying float a;uniform vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,a*.5*max(0.,1.-r));\n#include <colorspace_fragment>\n}" })); this.mote.frustumCulled = false; this.mote.renderOrder = 8; this.scene.add(this.mote); }
  dot() { if (this._dot) return this._dot; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.35, "rgba(255,255,255,.55)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.dispose = () => {}; return this._dot = t; }
  event(e) { this.fx.event(e); }
  frame(dt, me, mode, orbit) {
    const W = this.w, s = this.scene; this.time += dt; this.clock.value = W.t; this.water.u.t.value = this.water.bu.t.value = W.t; this.pace(dt); const fade = Math.exp(-dt * 5); for (const l of this.flashes) l.intensity *= fade;
    if (W.bridge.live || this.dirty) { this.bridge.update(); this.dirty = 0; } this.placeBooms();
    for (const o of this.postM) { const g = o.s; if (o.barge) { if (g.dmg >= 1) { o.m.position.y = Math.max(-9, o.m.position.y - dt * 1.2); o.m.rotation.z = Math.min(0.2, o.m.rotation.z + dt * 0.03); } else { o.m.position.y = W.wave(g.x, g.z) * 0.3; o.m.rotation.x = Math.sin(W.t * 0.7 + g.x) * 0.012; } }
      else { if (g.boat) { o.m.position.set(...g.p); o.m.position.y = 0.1 + W.wave(g.p[0], g.p[2]) * 0.8; o.m.rotation.y = g.boat.dir > 0 ? 0 : Math.PI; if (g.hp <= 0) o.m.rotation.x = Math.min(1.2, o.m.rotation.x + dt * 0.2); else { o.run = (o.run || 0) + dt; if (o.run > 0.18) { o.run = 0; for (const k of [-1, 1]) this.water.spot(g.p[0] + g.boat.dir * 3, g.p[2] + k * 1.4, { vz: k * 1.3, L: 7, s0: 1.4, s1: 4, a: 0.5, h: 0.6 }); this.water.spot(g.p[0] - g.boat.dir * 6, g.p[2], { L: 14, s0: 2.6, s1: 6.5, a: 0.75 }); } } } else if (g.hp <= 0) o.m.visible = false; if (o.tur) { o.tur.rotation.y = -g.az - o.m.rotation.y; o.tur.rotation.z = g.el; } } }
    this.beams.forEach((b, i) => { const g = W.guns.find((g) => g.tgt && Math.abs(g.p[0] - b.position.x) < 150); let y, x; if (g) { const d = [g.tgt.p[0] - b.position.x, g.tgt.p[1] - 38, g.tgt.p[2] - 8]; y = Math.atan2(d[0], d[2]); x = -Math.atan2(d[1], Math.hypot(d[0], d[2])); } else { y = Math.sin(W.t * 0.13 + i * 1.7) * 0.8; x = 0.07; } b.rotation.order = "YXZ"; b.rotation.y += (y - b.rotation.y) * dt * 2; b.rotation.x += (x - b.rotation.x) * dt * 2; b.visible = !W.bridge.cut.rail || i % 2; });
    const F = this.fx, tail = new V3();
    for (const v of W.vehicles) { let m = this.models.get(v); if (!v.alive || v.delay > 0) { if (m) { s.remove(m); this.models.delete(v); } continue; } if (!m) { m = craft(v.key); s.add(m); this.models.set(v, m); }
      m.position.set(...v.p); m.quaternion.set(...v.q); m.visible = !(v === me && mode === "nose"); m.props?.forEach((p, i) => p.rotation.z += dt * (i % 2 ? -43 : 40));
      if (v.a.type === "boat") F.wake(v, m, dt);
      else if (v.a.type === "ballistic" && v.p[1] < 9000) { m.updateMatrixWorld(); tail.set(-2.2, 0, 0).applyMatrix4(m.matrixWorld); if (rnd() < dt * 60) F.add(F.fire, tail.toArray(), [0, 0, 0], { L: 0.3, s0: 1.6, s1: 0.5, c: [5, 2.2, 0.8], a: 0.7 }); }
      else if (v.a.type === "wing" && v.key !== "liutyi" && rnd() < dt * 40) { m.updateMatrixWorld(); tail.set(-v.a.L * 0.52, v.key === "flamingo" ? 1 : 0, 0).applyMatrix4(m.matrixWorld); F.add(F.smoke, tail.toArray(), [0, 0, 0], { L: 0.5, s0: 0.3, s1: 1.6, c: [0.3, 0.29, 0.28], a: 0.12 }); } }
    for (const [v, m] of this.models) if (!W.vehicles.includes(v)) { s.remove(m); this.models.delete(v); }
    for (const m of W.missiles) { if (m.boost) { F.add(F.fire, m.p, [0, 0, 0], { L: 0.1, s0: 6, s1: 2, c: [8, 5.5, 2.6], a: 1 }); const k = m.last_ || m.p, n = 4; for (let i = 0; i < n; i++) F.add(F.smoke, m.p.map((q, j) => q + (k[j] - q) * i / n), [0, 0, 0], { L: 8, s0: 1.6, s1: 8, c: [0.75, 0.75, 0.75], a: 0.6, hot: i ? 0 : 0.6 }); } else F.add(F.fire, m.p, [0, 0, 0], { L: 0.08, s0: 1.8, s1: 1, c: [4, 2.2, 1.1], a: 0.8 }); m.last_ = [...m.p]; }
    for (const b of W.bombs) F.add(F.smoke, b.p, [0, 0, 0], { L: 0.1, s0: 0.9, s1: 0.9, c: [0.02, 0.02, 0.02], a: 1 });
    this.camera(dt, me, mode, orbit); F.update(dt); this.draw(me, orbit);
  }
  draw(me, orbit) {
    const W = this.w, s = this.scene, r = this.r, c = this.cam.position, under = c.y < W.wave(c.x, c.z), focus = orbit ? orbit.p : me ? me.p : [c.x, 0, c.z], f = new V3(); this.cam.getWorldDirection(f); r.info.reset();
    this.water.drawFoam(Math.min(0.05, W.t - (this.lastT ?? W.t)), focus[0] + (orbit ? 0 : f.x * 70), focus[2] + (orbit ? 0 : f.z * 70)); this.lastT = W.t;
    { const k = SHADOW * 0.7, t = this.key.target.position, st = SHADOW * 2 / 2048 * 8; t.set(Math.round((c.x + f.x * k) / st) * st, 10, Math.round((c.z + f.z * k) / st) * st); if (orbit) t.set(orbit.p[0], 10, orbit.p[2]); this.key.position.copy(t).addScaledVector(this.sunDir, 700); }
    if (under) { s.fog.color.set(this.night ? 0x04201f : 0x17504c); s.fog.near = 2; s.fog.far = this.night ? 55 : 75; } else { s.fog.color.copy(this.air.color); s.fog.near = this.air.near; s.fog.far = this.air.far + Math.max(0, c.y - 300) * 6; } this.water.u.far.value = this.fx.lit.far.value = under ? this.air.far : s.fog.far;
    s.background = under ? s.fog.color : null; this.skyMesh.visible = !under; this.under = under; this.mote.visible = under; for (const q of this.booms) q.net.renderOrder = under ? 4 : 0; /* the sea paints over the net otherwise */ this.water.mesh.position.set(c.x, 0, c.z);
    const h = this.fx.smoke.o.material.uniforms.h, h2 = this.fx.fire.o.material.uniforms.h, mir = this.q > 1 && !under && c.y < 700; this.water.u.mk.value = mir ? 1 - Math.max(0, (c.y - 400) / 300) : 0;
    if (mir) { h.value = h2.value = this.mirrorRT.height; this.aimRing.renderOrder = 9; const a = this.aimRing.visible; this.aimRing.visible = false; r.shadowMap.autoUpdate = false; this.water.drawMirror(this.cam); r.shadowMap.autoUpdate = true; this.aimRing.visible = a; }
    h.value = h2.value = this.pixH; r.setRenderTarget(this.post.main); r.setClearColor(0, 1); r.clear(); r.render(s, this.cam); this.post.finish(this.time, this.night, under, this.q > 0);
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
