// The bridge: boxes and tubes hung on the simulation's sticks, with one shader for paint, concrete, asphalt and track.
import * as THREE from "three";
import { NOISE } from "./glsl.js";
import { SEABED } from "./sim.js";
const V3 = THREE.Vector3, C = (h) => new THREE.Color(h);
const STEEL = 0xe6e8e6, CONC = 0xa9a498, ASPH = 0x3b3e42, DARK = 0x596066, K = { steel: 0, conc: 1, asph: 2, track: 3, plain: 4 };

export class BridgeMesh {
  constructor(view) {
    this.v = view; this.w = view.w; const B = this.w.bridge, rows = this.rows = [];
    // on(): along a stick from t0 to t1, offset y,z, size h,w.  box(): fixed in the world.  o.tube: round, standing up.
    const on = (part, st, t0, t1, y, z, h, w, c, k = 0, o = {}) => rows.push({ part, st, t0, t1, y, z, h, w, c, k, ...o }), box = (part, x, y, z, l, h, w, c, k = 1, o = {}) => rows.push({ part, box: [x, y, z, l, h, w], c, k, ...o });
    const track = (p, h) => { on(p, h, 0, 1, 0.02, 0, 0.3, 9, 0x6f675c, K.track); for (const z of [-3.2, -1.7, 1.7, 3.2]) on(p, h, 0, 1, 0.26, z, 0.2, 0.12, 0x7a6352, K.plain); };
    const rail = (p, h, z, y = 1.05) => { on(p, h, 0, 1, y, z, 0.08, 0.08, DARK, 4); on(p, h, 0, 1, y - 0.45, z, 0.05, 0.05, DARK, 4); for (let i = 0; i < 8; i++) on(p, h, (i + 0.5) / 8, (i + 0.5) / 8 + 0.003, y - 0.5, z, 1.05, 0.08, DARK, 4); };
    const broken = (p, h, end, w) => { for (let i = 0; i < 9; i++) { const z = (i / 8 - 0.5) * 2 * w * 0.94, L = 0.012 + 0.03 * Math.abs(Math.sin(p.id * 3.7 + i * 2.3)); on(p, h, end ? 1 - 0.01 : -L, end ? 1 + L : 0.01, -0.5 - (i % 3) * 0.12, z, 0.5, w * 0.2, 0x8b867b, 1, { cut: 1 }); on(p, h, end ? 1 : -L * 1.9, end ? 1 + L * 1.9 : 0, -0.35 - (i % 2) * 0.35, z + 0.4, 0.07, 0.07, 0x5a3a28, 4, { cut: 1 }); } };
    for (const p of B.parts) { const isRail = p.line === "rail";
      if (p.box) { const big = p.kind === "archpier", yT = p.top, bx = p.box[0] * 2 + 5, bz = p.box[2] * 2 + 5;
        box(p, p.x, 1, p.z, bx, 3.6, bz, 0x99958a, 1, { foot: 1 }); box(p, p.x, 2.95, p.z, bx - 1.6, 0.5, bz - 1.6, 0x99958a, 1, { foot: 1 }); const nx = big ? 4 : 3, nz = Math.round(bz / 3.4); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(p, p.x + ((i + 0.5) / nx - 0.5) * (bx - 1), (SEABED - 1.5) / 2, p.z + ((j + 0.5) / nz - 0.5) * (bz - 1), 1.3, -SEABED, 1.3, 0x6c5a48, 4, { foot: 1, tube: 1 });
        if (big) for (const s of [-1, 1]) { const z = p.z + s * (isRail ? 8 : 12); box(p, p.x, yT / 2 + 1, z, 5.4, yT - 1, 6.4, CONC, 1, { stump: 1 }); box(p, p.x, yT / 2 + 1, z, 6.6, yT - 1, 3.6, CONC, 1, { stump: 1 }); }
        else if (isRail) { box(p, p.x, yT / 2 + 1, p.z, 2.6, yT - 2, 5.4, CONC, 1, { stump: 1 }); for (const s of [-1, 1]) box(p, p.x, yT / 2 + 1, p.z + s * 2.7, 2.6, yT - 2, 2.6, CONC, 1, { stump: 1, tube: 1 }); }
        else for (const s of [-1, 1]) { box(p, p.x, yT / 2 + 1, p.z + s * 6.8, 2.6, yT - 2, 2.4, CONC, 1, { stump: 1 }); for (const q of [-1, 1]) box(p, p.x, yT / 2 + 1, p.z + s * 6.8 + q * 1.2, 2.6, yT - 2, 2.6, CONC, 1, { stump: 1, tube: 1 }); }
        const cw = big ? (isRail ? 27 : 36) : isRail ? 10 : 24; box(p, p.x, yT, p.z, big ? 7 : 4.2, 1.6, cw, CONC); box(p, p.x, yT - 1.4, p.z, big ? 6 : 3.4, 1.4, cw - 4, CONC); if (!big) for (const s of isRail ? [-2.6, 2.6] : [-9, -5, 5, 9]) box(p, p.x, yT + 0.95, p.z + s, 3.2, 0.5, 1, 0x3a3a38, 4); }
      else if (p.kind === "span") p.halves.forEach((h, end) => {
        on(p, h, 0, 1, -0.5, 0, 0.7, p.w * 2, isRail ? 0xa2a49f : ASPH, isRail ? 1 : 2);
        if (isRail) { for (const s of [-1, 1]) { on(p, h, 0, 1, -2.35, s * 2.6, 2.9, 0.25, STEEL); on(p, h, 0, 1, -3.75, s * 2.6, 0.18, 1.1, STEEL); on(p, h, 0, 1, 0.15, s * 5, 0.6, 0.3, CONC, 1); rail(p, h, s * 6.3); } for (let i = 0; i < 5; i++) on(p, h, (i + 0.5) / 5 - 0.004, (i + 0.5) / 5 + 0.004, -2.2, 0, 2.2, 5, STEEL); track(p, h); }
        else { for (const s of [-1, 1]) { for (const q of [4.4, 9.6]) { on(p, h, 0, 1, -2.35, s * q, 2.9, 0.25, STEEL); on(p, h, 0, 1, -3.75, s * q, 0.18, 1.2, STEEL); } on(p, h, 0, 1, 0.35, s * 13.2, 1, 0.45, CONC, 1); on(p, h, 0, 1, 1.05, s * 13.2, 0.1, 0.14, DARK, 4); on(p, h, 0, 1, -0.7, s * 13.45, 1, 0.16, 0x9aa0a0, 1); for (let i = 0; i < 5; i++) on(p, h, (i + 0.5) / 5 - 0.004, (i + 0.5) / 5 + 0.004, -2.2, s * 7, 2.2, 5.2, STEEL); on(p, h, 0.5, 0.507, 4.6, s * 0.5, 9.2, 0.22, 0x7b8488, 4, { tube: 1 }); on(p, h, 0.497, 0.51, 9.1, s * 1.7, 0.14, 2.8, 0x7b8488, 4); on(p, h, 0.49, 0.517, 9.0, s * 3, 0.16, 0.9, 0xe8e2d2, 4, { lamp: 1 }); }
          on(p, h, 0, 1, 0.35, 0, 1, 0.6, CONC, 1); for (const s of [-12.2, -1.2, 1.2, 12.2]) on(p, h, 0, 1, -0.13, s, 0.06, 0.2, 0xb9b9b0, 4); }
        broken(p, h, !end, p.w); });
      else if (p.kind === "rib") { const h = p.halves[0], i = Math.round((p.x / 227 + 0.5) * 12 - 0.5); for (const s of [-1, 1]) { on(p, h, -0.01, 1.01, 0, s * p.w, 2.9, 1.9, STEEL, 0, { lean: s }); for (const y of [-1.45, 1.45]) on(p, h, -0.01, 1.01, y, s * p.w, 0.16, 2.3, STEEL, 0, { lean: s }); }
        if (i > 1 && i < 10) { on(p, h, 0.46, 0.54, 0, 0, 1.4, p.w * 2, STEEL, 0, { lean: 0 }); for (const s of [-1, 1]) on(p, h, 0, 1, 0.1, 0, 0.7, 0.7, STEEL, 0, { cross: s }); } }
      else { const h = p.halves[0]; on(p, h, 0, 1, -0.5, 0, 0.7, p.w * 2, isRail ? 0xa2a49f : ASPH, isRail ? 1 : 2);
        for (const s of [-1, 1]) { on(p, h, 0, 1, -1.5, s * p.w, 2.8, 0.9, STEEL); on(p, h, 0, 1, -2.95, s * p.w, 0.16, 1.5, STEEL); if (isRail) { on(p, h, 0, 1, 10.6, s * 7, 0.9, 0.8, STEEL); on(p, h, 0, 0.03, 5, s * 7, 11, 0.6, STEEL); on(p, h, 0, 1, 5, s * 7, 0.6, 0.5, STEEL, 0, { diag: 10.2 }); rail(p, h, s * 6.1); } else { on(p, h, 0, 1, 0.35, s * 13.2, 1, 0.45, CONC, 1); on(p, h, 0, 1, 1.05, s * 13.2, 0.1, 0.14, DARK, 4); } }
        for (let i = 0; i < 4; i++) on(p, h, i / 4, i / 4 + 0.02, -1.9, 0, 1.7, p.w * 2, STEEL);
        if (isRail) { on(p, h, 0.5, 0.53, 10.6, 0, 0.6, 14, STEEL); on(p, h, 0, 0.03, 10.6, 0, 0.6, 14, STEEL); track(p, h); } else { on(p, h, 0, 1, 0.35, 0, 1, 0.6, CONC, 1); for (const s of [-12.2, -1.2, 1.2, 12.2]) on(p, h, 0, 1, -0.13, s, 0.06, 0.2, 0xb9b9b0, 4); } } }
    for (const l of ["rail", "road"]) { const a = B[l + "Arch"]; a.bays.forEach((b, i) => { if (!i) return; for (const s of [-1, 1]) rows.push({ part: b, hang: [a.nodes[i], b.n[0]], arch: a, s, w: b.w, c: STEEL, k: 0, tube: 1 }); }); }
    const boxes = rows.filter((r) => !r.tube), tubes = rows.filter((r) => r.tube); this.mats = this.material(); this.meshes = [[new THREE.BoxGeometry(1, 1, 1), boxes], [new THREE.CylinderGeometry(0.5, 0.5, 1, 10), tubes]].map(([g, list]) => {
      const kind = new Float32Array(list.length); list.forEach((r, i) => { kind[i] = r.lamp ? 5 : r.k; }); g.setAttribute("kind", new THREE.InstancedBufferAttribute(kind, 1)); const m = new THREE.InstancedMesh(g, this.mats, list.length); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; view.scene.add(m); return { m, list }; });
    this.lampParts = B.parts.filter((p) => p.kind === "span" && p.line === "road");
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(this.lampParts.length * 12), 3)); this.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ map: view.dot(), size: 11, color: C(0xffa552).multiplyScalar(1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lamps.visible = view.night; this.lamps.frustumCulled = false; view.scene.add(this.lamps);
    this.update();
  }
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 }), U = this.u = { glow: { value: this.v.night ? 1 : 0 } };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float kind;varying float vk;varying vec3 lp,wp,lu,ln;").replace("#include <project_vertex>", "#include <project_vertex>\nvk=kind;lu=position;ln=normal;lp=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vk;varying vec3 lp,wp,lu,ln;uniform float glow;float rk,mk,lampy;${NOISE}`).replace("#include <color_fragment>", `#include <color_fragment>
        float dist=length(cameraPosition-wp),nearK=1.-smoothstep(120.,420.,dist);vec2 q=abs(ln.y)>.5?wp.xz:abs(ln.x)>.5?wp.zy:wp.xy;float n=fbm(q*.35),n2=fbm(q*2.3);rk=.7;mk=0.;lampy=0.;vec3 c=diffuseColor.rgb;
        if(vk<.5){c*=.86+.2*n;float seam=smoothstep(.06,.0,abs(fract(lp.x/9.5+.5)-.5)*9.5)*step(12.,abs(lp.x)*2.+13.*step(6.,abs(lp.x)));c*=1.-.25*seam*nearK;float drip=smoothstep(.62,.85,vn(vec2(q.x*1.3,q.y*.12)));c=mix(c,vec3(.30,.17,.10),drip*.22*(1.-abs(ln.y)));rk=.42+.2*n2;mk=.25;}
        else if(vk<1.5){c*=.72+.42*n+.14*(n2-.5);float form=smoothstep(.05,.0,abs(fract(wp.y/2.4)-.5)*2.4)*(1.-abs(ln.y));c*=1.-.22*form*nearK;float streak=smoothstep(.5,.9,vn(vec2(q.x*1.1,q.y*.07+3.)));c*=1.-.28*streak*(1.-abs(ln.y));float tide=1.-smoothstep(.7,1.9,wp.y+n2*.7);c=mix(c,vec3(.055,.065,.04),tide*.85);c=mix(c,c*vec3(.86,.92,.82),1.-smoothstep(1.5,6.,wp.y));rk=mix(.92,.35,tide);}
        else if(vk<2.5){float z=abs(lp.z);float lane=smoothstep(.9,.2,abs(abs(z-6.7)-1.)*1.)*.25;c*=.8+.35*n2+lane*.3;float dash=step(abs(z-6.7),.11)*step(.55,fract(lp.x/9.));c=mix(c,vec3(.62),dash*step(.5,ln.y));rk=.88;lampy=exp(-lp.x*lp.x*.012)*step(.5,ln.y);}
        else if(vk<3.5){float sl=smoothstep(.42,.5,abs(fract(lp.x/.62)-.5)*1.6)*step(abs(abs(lp.z)-2.45),1.35);c*=.7+.6*n2;c=mix(c,vec3(.38,.36,.33),mix(.3,sl,nearK*step(dist,240.))*step(.5,ln.y));rk=.95;lampy=.0;}
        else if(vk<4.5){rk=.6;mk=.2;}
        diffuseColor.rgb=c;`).replace("#include <roughnessmap_fragment>", "float roughnessFactor=rk;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=mk;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(vk>4.5)totalEmissiveRadiance+=vec3(1.,.66,.33)*9.*glow;totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.28)*lampy*2.6*glow;"); };
    return m;
  }
  update() { // follow the simulation: called every frame while anything is falling
    const M = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3(), P = new V3(), a = new V3(), b = new V3(), c = new THREE.Color(), soot = C(0x0d0b0a);
    for (const { m, list } of this.meshes) { list.forEach((r, i) => {
      if (r.box) { let [x, y, z, l, h, w] = r.box; if (r.part.down && !r.foot) { if (r.stump) { const top = 3.5 + 2.5 * Math.abs(Math.sin(r.part.id + z)); h = top; y = 1.8 + top / 2; } else h = l = w = 0.001; } M.makeScale(l, h, w).setPosition(x, y, z); }
      else if (r.hang) { const gone = r.arch.down || r.part.down; a.set(...r.hang[0].p); b.set(...r.hang[1].p); a.z += r.s * (r.w * 0.8); b.z += r.s * r.w; const L = gone ? 0.001 : Math.max(0.01, a.y - b.y), t = gone ? 0.001 : 0.28; Y.subVectors(a, b).normalize(); X.set(1, 0, 0); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); M.makeBasis(X.multiplyScalar(t), Y.multiplyScalar(L), Z.multiplyScalar(t)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
      else if (r.cut && !r.part.down) M.makeScale(0, 0, 0);
      else { a.set(...r.st.a.p); b.set(...r.st.b.p); X.subVectors(b, a); const L = X.length() || 1; X.divideScalar(L); Z.set(0, 0, 1); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); let ln = L * (r.t1 - r.t0), h = r.h, w = r.w;
        P.copy(a).addScaledVector(X, L * (r.t0 + r.t1) / 2); let z = r.z; const lean = Math.max(0, Math.min(1, ((r.st.a.p[1] + r.st.b.p[1]) / 2 - 35) / 45)); if (r.lean !== undefined) { z *= 1 - 0.35 * lean; if (!r.lean) w *= 1 - 0.35 * lean; }
        P.addScaledVector(Y, r.y).addScaledVector(Z, z); const turn = (ax, an) => { const nx = X.clone().multiplyScalar(Math.cos(an)).addScaledVector(ax, Math.sin(an)); if (ax === Y) Y.crossVectors(Z, nx); else Z.crossVectors(nx, Y); X.copy(nx); };
        if (r.diag) { ln = Math.hypot(L, r.diag); turn(Y, Math.atan2(r.diag, L) * (r.part.id % 2 ? 1 : -1)); } if (r.cross) { const W = r.part.w * 2 * (1 - 0.35 * lean); ln = Math.hypot(L, W); turn(Z, Math.atan2(W, L) * r.cross); }
        if (!r.st.on) ln *= 0.55; M.makeBasis(X.multiplyScalar(ln), Y.multiplyScalar(h), Z.multiplyScalar(w)).setPosition(P); }
      m.setMatrixAt(i, M); m.setColorAt(i, c.set(r.c).lerp(soot, Math.min(0.85, r.part.dmg * 0.7))); }); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    const p = this.lamps.geometry.attributes.position; let n = 0; this.lampParts.forEach((s) => s.halves.forEach((h) => { const a = h.a.p, b = h.b.p, off = s.down || this.w.bridge.cut.road; for (const q of [-3, 3]) p.setXYZ(n++, (a[0] + b[0]) / 2, off ? -500 : (a[1] + b[1]) / 2 + 8.8, a[2] + q); })); p.needsUpdate = true; this.u.glow.value = this.v.night && !this.w.bridge.cut.road ? 1 : 0;
    const t = this.v.deckTex, D = t.image.data; D.fill(0, 0); for (const q of this.w.bridge.parts) if (!q.down && (q.kind === "span" || q.kind === "bay") && !(q.arch?.down)) { const row = q.line === "rail" ? 0 : 1, h0 = q.halves[0].a.p[0], h1 = q.halves[q.halves.length - 1].b.p[0], i0 = Math.round((Math.min(h0, h1) / 2120 + 0.5) * 512), i1 = Math.round((Math.max(h0, h1) / 2120 + 0.5) * 512); for (let i = Math.max(0, i0); i < Math.min(512, i1); i++) D[row * 512 + i] = 255; } t.needsUpdate = true;
  }
}
