// Splashes, ripples, drips and glints. Drops are one instanced draw, stretched along their flight; the crown of a
// splash is a torn sheet of water; rings live in the ocean shader (water.setRipples); foam left behind by splashes
// and hulls lives in a map around the player that the ocean reads (water.setTrail).
//   ctx.fx.splash(pos, scale) ripple(pos, scale) drip(pos) sparkle(pos) wake(pos, radius, strength)
import * as THREE from 'three';

const MAX = 900, MAPS = 96, TRAIL = 512;

export function createEffects(ctx) {
  const { scene, renderer } = ctx, L = ctx.LAYER_NOREFLECT ?? 1;
  const light = { uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };

  // --- drops, mist and glints ---
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), aVel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', aPos); geo.setAttribute('aVel', aVel); geo.instanceCount = 0;
  const dropMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: light, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec4 aPos, aVel; varying vec2 vQ; varying float vA, vK, vStretch;
      void main() {
        vK = floor(aVel.w); vA = fract(aVel.w) * 1.0101; vQ = position.xy * 2.0;
        vec4 c = viewMatrix * vec4(aPos.xyz, 1.0); vec2 v = (viewMatrix * vec4(aVel.xyz, 0.0)).xy; float sp = length(v);
        vec2 y = sp > 0.01 && vK < 0.5 ? v / sp : vec2(0.0, 1.0), x = vec2(y.y, -y.x);
        float st = vK < 0.5 ? 1.0 + min(sp * 0.010 / aPos.w, 3.0) : 1.0; vStretch = st;
        float s = max(aPos.w, -c.z * 0.0011);  // never thinner than a pixel
        vA *= min(1.0, aPos.w / s + 0.25);
        c.xy += (x * position.x + y * position.y * st) * s * 2.0; gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uAmb, uSunDir; varying vec2 vQ; varying float vA, vK, vStretch;
      void main() {
        float r = dot(vQ, vQ); if (r > 1.0) discard; vec3 c; float a;
        if (vK < 0.5) {            // a drop: bright rim, dark heart, a hard point of sun
          vec3 n = vec3(vQ, sqrt(1.0 - r)); vec3 l = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          float rim = pow(1.0 - n.z, 1.6), s = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.0), 60.0), back = pow(max(dot(-n, l) * 0.5 + 0.5, 0.0), 3.0);
          a = (0.34 + 0.40 * rim) * smoothstep(1.0, 0.8, r) * vA; c = (uAmb * (0.7 + 0.9 * max(n.y, 0.0)) + uSun * 0.16 * back) * a + uSun * s * 0.9 * vA;
        } else if (vK < 1.5) {     // mist
          a = exp(-r * 3.2) * (1.0 - r) * vA * 0.13; c = (uAmb * 1.1 + uSun * 0.2) * a;
        } else {                   // glint: a small four-pointed star
          float s = exp(-r * 26.0) * 2.4 + (exp(-abs(vQ.x) * 26.0) * exp(-abs(vQ.y) * 3.4) + exp(-abs(vQ.y) * 26.0) * exp(-abs(vQ.x) * 3.4)) * 0.8 * (1.0 - r);
          a = 0.0; c = (uSun * 0.5 + uAmb * 2.0 + 0.25) * s * vA;
        }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const drops = new THREE.Mesh(geo, dropMat); drops.frustumCulled = false; drops.renderOrder = 40; drops.layers.set(L); drops.visible = false; scene.add(drops);
  const P = []; // {x,y,z,vx,vy,vz,s,life,age,kind,ring}
  const add = p => { if (P.length >= MAX) P.shift(); P.push(p); };

  // --- crowns ---
  const crownGeo = new THREE.CylinderGeometry(1, 0.62, 1, 128, 10, true).translate(0, 0.5, 0);
  const crowns = Array.from({ length: 6 }, () => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...light, uAge: { value: 0 }, uSeed: { value: 0 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        uniform float uAge, uSeed; varying vec3 vN, vV; varying vec2 vU;
        void main() {
          vU = uv; float a = uv.x * 6.2831853;
          float j = 0.64 + 0.10 * sin(a * 5.0 + uSeed) + 0.07 * sin(a * 11.0 + uSeed * 2.3) + 0.045 * sin(a * 19.0 - uSeed); // rounded lobes, not blades
          vec3 p = position; p.y *= max(j, 0.15); float flare = 1.0 + p.y * p.y * 0.8; p.xz *= flare * (1.0 + 0.05 * sin(a * 7.0 + p.y * 6.0 + uSeed));
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; vN = normalMatrix * normalize(vec3(cos(a) , -0.6, sin(a)) .zyx); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun, uAmb, uSunDir; uniform float uAge, uSeed; varying vec3 vN, vV; varying vec2 vU;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
        void main() {
          vec3 N = normalize(vN), V = normalize(vV); if (dot(N, V) < 0.0) N = -N;
          vec2 q = vec2(vU.x * 26.0, vU.y * 4.0 - uAge * 3.0) + uSeed;
          float t = n(q) * 0.6 + n(q * 2.3) * 0.4, tear = smoothstep(uAge * 1.05 + vU.y * 0.50 - 0.22, uAge * 1.05 + vU.y * 0.50 + 0.10, t);
          float fr = pow(1.0 - abs(dot(N, V)), 2.0), streak = smoothstep(0.45, 0.8, n(vec2(vU.x * 60.0 + uSeed, vU.y * 3.0)));
          vec3 l = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); float s = pow(max(dot(normalize(N + (t - 0.5) * 0.9), normalize(l + V)), 0.0), 40.0);
          float lip = 1.0 - smoothstep(0.55, 1.0, vU.y + (t - 0.5) * 0.45); // the rim breaks up into the drops, it has no cut edge
          float a = tear * lip * (0.30 + 0.55 * fr + 0.32 * streak) * smoothstep(1.0, 0.7, uAge) * smoothstep(0.0, 0.06, vU.y);
          gl_FragColor = vec4((uAmb * 1.15 + uSun * 0.13) * a + uSun * s * 0.35 * tear * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(crownGeo, m); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 39; mesh.layers.set(L); scene.add(mesh); return { mesh, age: 9, scale: 1 };
  });
  let crownI = 0;

  // --- foam map ---
  const mk = () => new THREE.WebGLRenderTarget(TRAIL, TRAIL, { type: THREE.HalfFloatType, depthBuffer: false });
  let ta = mk(), tb = mk(), tx = 0, tz = 0, stamps = [];
  const texel = MAPS / TRAIL, cam = new THREE.Camera(), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fadeMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tex: { value: null }, off: { value: new THREE.Vector2() }, keep: { value: 1 }, sub: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tex; uniform vec2 off; uniform float keep, sub;
      void main() { vec2 u = vUv + off; if (any(lessThan(u, vec2(0.002))) || any(greaterThan(u, vec2(0.998)))) { gl_FragColor = vec4(0.0); return; }
      float e = 1.0 / ${TRAIL}.0, c = texture2D(tex, u).r, b = (texture2D(tex, u + vec2(e, 0.)).r + texture2D(tex, u - vec2(e, 0.)).r + texture2D(tex, u + vec2(0., e)).r + texture2D(tex, u - vec2(0., e)).r) * 0.25;
      gl_FragColor = vec4(max(mix(c, b, 0.05) * keep - sub, 0.0), 0.0, 0.0, 1.0); }`,
  });
  const fadeScene = new THREE.Scene(), fade = new THREE.Mesh(tri, fadeMat); fade.frustumCulled = false; fadeScene.add(fade);
  const SM = 48, sGeo = new THREE.InstancedBufferGeometry(); sGeo.index = base.index; sGeo.setAttribute('position', base.attributes.position);
  const sAt = new THREE.InstancedBufferAttribute(new Float32Array(SM * 4), 4).setUsage(THREE.DynamicDrawUsage); sGeo.setAttribute('aS', sAt);
  const stamp = new THREE.Mesh(sGeo, new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec4 aS; varying vec2 vQ; varying float vS; void main(){ vQ = position.xy * 2.0; vS = aS.w; gl_Position = vec4(aS.xy + position.xy * 2.0 * aS.z, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vQ; varying float vS; void main(){ gl_FragColor = vec4(vS * smoothstep(1.0, 0.25, length(vQ)), 0.0, 0.0, 1.0); }',
  })); stamp.frustumCulled = false; const sScene = new THREE.Scene(); sScene.add(stamp);
  let trailLive = 0;
  function renderTrail(dt) {
    const cx = Math.round(ctx.camera.position.x / texel) * texel, cz = Math.round(ctx.camera.position.z / texel) * texel;
    if (!stamps.length && trailLive <= 0) { tx = cx; tz = cz; return; }
    if (stamps.length) trailLive = 14; else trailLive -= dt;
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
    fadeMat.uniforms.tex.value = ta.texture; fadeMat.uniforms.off.value.set((cx - tx) / MAPS, (cz - tz) / MAPS); fadeMat.uniforms.keep.value = trailLive <= 0 ? 0 : Math.exp(-dt * 0.30); fadeMat.uniforms.sub.value = dt * 0.03;
    tx = cx; tz = cz; renderer.setRenderTarget(tb); renderer.render(fadeScene, cam);
    const n = Math.min(SM, stamps.length);
    if (n) {
      for (let i = 0; i < n; i++) { const s = stamps[i]; sAt.setXYZW(i, (s.x - tx) / MAPS * 2, (s.z - tz) / MAPS * 2, s.r / MAPS * 2, s.k); }
      sAt.needsUpdate = true; sGeo.instanceCount = n; renderer.render(sScene, cam); stamps.splice(0, n);
    }
    [ta, tb] = [tb, ta]; renderer.setRenderTarget(prev); renderer.autoClear = auto;
    ctx.water?.setTrail?.(ta.texture, tx, tz, MAPS);
  }

  // --- rings ---
  let rings = [];
  const ripple = (pos, scale = 1) => { rings.unshift({ x: pos.x, z: pos.z, age: 0, scale }); if (rings.length > 20) rings.length = 20; };
  const R = Math.random, sea = (x, z) => ctx.water?.heightAt?.(x, z) || 0;
  const wake = (pos, radius = 0.6, strength = 0.8) => { if (stamps.length < 200) stamps.push({ x: pos.x, z: pos.z, r: radius, k: strength }); };

  function splash(pos, scale = 1) {
    const y = sea(pos.x, pos.z), s = Math.sqrt(scale), n = Math.round(40 + 80 * Math.min(scale, 3));
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, up = (1.5 + 2.6 * R() * R()) * s, out = (0.35 + 1.25 * R()) * s;
      add({ x: pos.x + Math.cos(a) * 0.10 * scale, y: y + 0.02, z: pos.z + Math.sin(a) * 0.10 * scale, vx: Math.cos(a) * out, vy: up, vz: Math.sin(a) * out, s: (0.004 + 0.012 * R() * R()) * (0.7 + 0.5 * s), life: 2.5, age: -R() * 0.05, kind: 0, ring: R() < 0.14 });
    }
    // the jet that shoots up once the hole closes
    for (let i = 0; i < 10 * s; i++) add({ x: pos.x + (R() - 0.5) * 0.04, y, z: pos.z + (R() - 0.5) * 0.04, vx: (R() - 0.5) * 0.35, vy: (1.6 + 1.9 * R()) * s, vz: (R() - 0.5) * 0.35, s: (0.008 + 0.014 * R()) * s, life: 2.5, age: -0.12 - R() * 0.06, kind: 0, ring: R() < 0.3 });
    if (scale > 0.45) for (let i = 0; i < 7 * s; i++) add({ x: pos.x + (R() - 0.5) * 0.3 * scale, y: y + 0.08 * s, z: pos.z + (R() - 0.5) * 0.3 * scale, vx: (R() - 0.5) * 0.7 * s, vy: 0.5 + R() * 0.7 * s, vz: (R() - 0.5) * 0.7 * s, s: (0.12 + 0.16 * R()) * s, life: 0.7 + R() * 0.4, age: 0, kind: 1 });
    const c = crowns[crownI++ % crowns.length]; c.age = 0; c.scale = scale; c.mesh.position.set(pos.x, y - 0.01, pos.z); c.mesh.rotation.y = R() * 6.28; c.mesh.material.uniforms.uSeed.value = R() * 50; c.mesh.visible = true;
    ripple(pos, Math.min(2.6, 0.7 + scale * 0.8)); wake(pos, 0.35 * s + 0.15, Math.min(0.8, 0.30 + scale * 0.2));
    for (let i = 0; i < 3 * scale; i++) wake({ x: pos.x + (R() - 0.5) * scale, z: pos.z + (R() - 0.5) * scale }, 0.1 + 0.2 * R() * s, 0.42);
  }
  const drip = pos => add({ x: pos.x, y: pos.y, z: pos.z, vx: (R() - 0.5) * 0.12, vy: -0.05, vz: (R() - 0.5) * 0.12, s: 0.004 + R() * 0.004, life: 3, age: 0, kind: 0, ring: true });
  const sparkle = pos => add({ x: pos.x + (R() - 0.5) * 0.12, y: pos.y + (R() - 0.5) * 0.12, z: pos.z + (R() - 0.5) * 0.12, vx: 0, vy: 0.05, vz: 0, s: 0.05 + R() * 0.06, life: 0.55 + R() * 0.4, age: 0, kind: 2 });

  return {
    splash, ripple, drip, sparkle, wake, renderTrail,
    update(dt) {
      const U = ctx.water?.uniforms; if (U) { light.uSun.value.copy(U.uSunCol.value); light.uAmb.value.copy(U.uAmbient.value); light.uSunDir.value.copy(U.uSunDir.value); }
      for (const r of rings) r.age += dt; rings = rings.filter(r => r.age < 5.5); ctx.water?.setRipples?.(rings);
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.age += dt; if (p.age < 0) continue;
        if (p.kind === 0) { p.vy -= 9.81 * dt; const k = Math.exp(-dt * 0.35); p.vx *= k; p.vz *= k; } else if (p.kind === 1) { p.vy -= 1.4 * dt; const k = Math.exp(-dt * 2.4); p.vx *= k; p.vy *= k; p.vz *= k; p.s *= 1 + dt * 1.3; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        let dead = p.age > p.life;
        if (p.kind === 0 && p.vy < 0 && p.y < 0.9) { const h = sea(p.x, p.z); if (p.y < h) { dead = true; if (p.ring) ripple(p, 0.14 + p.s * 9); } }
        if (dead) { P.splice(i, 1); continue; }
        const f = p.age / p.life, a = p.kind === 0 ? 0.95 : p.kind === 1 ? (1 - f) * Math.min(1, p.age * 12) : Math.sin(f * Math.PI);
        aPos.setXYZW(n, p.x, p.y, p.z, p.s); aVel.setXYZW(n, p.vx, p.vy, p.vz, p.kind + Math.min(0.99, Math.max(0, a) * 0.99)); n++;
      }
      geo.instanceCount = n; drops.visible = n > 0; if (n) { aPos.needsUpdate = aVel.needsUpdate = true; }
      for (const c of crowns) if (c.mesh.visible) {
        c.age += dt; const T = 0.52 * Math.sqrt(0.5 + c.scale * 0.5), f = c.age / T; if (f >= 1) { c.mesh.visible = false; continue; }
        const s = Math.sqrt(c.scale), h = 4 * f * (1 - f) * 0.66 * s + 0.02; c.mesh.scale.set((0.09 + 0.30 * Math.pow(f, 0.6)) * s, h, (0.09 + 0.30 * Math.pow(f, 0.6)) * s); c.mesh.material.uniforms.uAge.value = f;
      }
    },
  };
}
