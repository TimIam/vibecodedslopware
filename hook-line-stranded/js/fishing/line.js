// Fishing line: a verlet rope pinned at the rod tip and at the lure, drawn as a camera-facing ribbon that never gets
// thinner than about a pixel. Slack line sags and lies on the water; a loaded one is straight and hums.
import * as THREE from 'three';
import { clamp, lerp } from '../core/util.js';

const N = 34;
export function createLine(ctx) {
  const px = new Float32Array(N * 3), pp = new Float32Array(N * 3), rx = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), col = new Float32Array(N * 8), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.layers.set(ctx.LAYER_NOREFLECT); mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'fishing-line';
  ctx.scene.add(mesh);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), side = new THREE.Vector3(), view = new THREE.Vector3(), d = new THREE.Vector3();
  let live = false, hum = 0;

  function reset(from, to) {
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = lerp(from.getComponent(k), to.getComponent(k), i / (N - 1)); px[i * 3 + k] = pp[i * 3 + k] = v; }
    live = true;
  }
  // slack: extra length as a fraction of the straight distance. floats: rest on the water. tension 0..1 for the hum.
  function step(dt, from, to, { slack = 0.02, tension = 0, floats = true, wind = 0 } = {}) {
    if (!live) reset(from, to);
    const straight = from.distanceTo(to), seg = straight * (1 + slack) / (N - 1), h = clamp(dt, 0.001, 0.034), drag = Math.pow(0.12, h), t0 = ctx.time.t;
    for (let i = 1; i < N - 1; i++) {
      const o = i * 3, gust = wind * Math.sin(t0 * 1.3 + i * 0.25) * h * h;
      for (let k = 0; k < 3; k++) { const v = (px[o + k] - pp[o + k]) * drag; pp[o + k] = px[o + k]; px[o + k] += clamp(v, -0.8, 0.8); }
      px[o + 1] -= 9.8 * h * h; px[o] += gust; px[o + 2] += gust * 0.6;
    }
    const iter = slack > 0.05 ? 14 : 22;
    for (let n = 0; n < iter; n++) {
      px[0] = from.x; px[1] = from.y; px[2] = from.z;
      const e = (N - 1) * 3; px[e] = to.x; px[e + 1] = to.y; px[e + 2] = to.z;
      for (let j = 0; j < N - 1; j++) {
        const i = n & 1 ? N - 2 - j : j, p = i * 3, q = p + 3;
        let dx = px[q] - px[p], dy = px[q + 1] - px[p + 1], dz = px[q + 2] - px[p + 2];
        const L = Math.hypot(dx, dy, dz) || 1e-6, wa = i === 0 ? 0 : 1, wb = i === N - 2 ? 0 : 1, f = (L - seg) / L / (wa + wb || 1);
        if (L < seg && slack > 0.01) continue; // a string only pulls
        dx *= f; dy *= f; dz *= f;
        px[p] += dx * wa; px[p + 1] += dy * wa; px[p + 2] += dz * wa; px[q] -= dx * wb; px[q + 1] -= dy * wb; px[q + 2] -= dz * wb;
      }
    }
    // the solver alone lets a tight line droop, so pull it onto the true shallow curve the tighter it is
    const stiff = clamp(1 - slack / 0.03) ** 2 * 0.9, sag = straight * Math.sqrt(0.375 * slack);
    if (stiff > 0) for (let i = 1; i < N - 1; i++) {
      const o = i * 3, u = i / (N - 1);
      px[o] = lerp(px[o], lerp(from.x, to.x, u), stiff); px[o + 1] = lerp(px[o + 1], lerp(from.y, to.y, u) - sag * 4 * u * (1 - u), stiff); px[o + 2] = lerp(px[o + 2], lerp(from.z, to.z, u), stiff);
    }
    if (floats) for (let i = 1; i < N - 1; i++) {
      const o = i * 3; if (px[o + 1] > 0.6) continue;
      const w = ctx.water.heightAt(px[o], px[o + 2]) + 0.012;
      if (px[o + 1] < w) { px[o + 1] = lerp(px[o + 1], w, 0.6); pp[o + 1] = px[o + 1]; pp[o] = lerp(pp[o], px[o], 0.3); pp[o + 2] = lerp(pp[o + 2], px[o + 2], 0.3); }
    }
    hum = lerp(hum, tension > 0.45 ? (tension - 0.45) * 0.05 : 0, 0.2);
    draw(tension);
  }
  function draw(tension) {
    const cam = ctx.camera.position, night = ctx.sky.preset?.night || 0, tt = ctx.time.t;
    const ppx = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) / (ctx.renderer.domElement.height || 900);
    rx.set(px);
    if (hum > 0.0004) { // vibration, sideways to the view
      t.set(px[(N - 1) * 3] - px[0], 0, px[(N - 1) * 3 + 2] - px[2]).normalize(); side.set(-t.z, 0, t.x);
      for (let i = 1; i < N - 1; i++) { const u = i / (N - 1), w = Math.sin(u * Math.PI) * hum * Math.sin(tt * 97 + u * 9); rx[i * 3] += side.x * w; rx[i * 3 + 1] += w * 0.7; rx[i * 3 + 2] += side.z * w; }
    }
    const base = lerp(0.86, 0.34, night), red = clamp((tension - 0.75) * 3, 0, 1);
    for (let i = 0; i < N; i++) {
      const o = i * 3; a.fromArray(rx, Math.max(0, i - 1) * 3); b.fromArray(rx, Math.min(N - 1, i + 1) * 3); d.fromArray(rx, o);
      t.subVectors(b, a); view.subVectors(d, cam); const dist = view.length();
      side.crossVectors(t, view).normalize();
      const w = Math.max(0.0011, dist * ppx * 0.85), v = i * 6, c = i * 8;
      pos[v] = d.x + side.x * w; pos[v + 1] = d.y + side.y * w; pos[v + 2] = d.z + side.z * w;
      pos[v + 3] = d.x - side.x * w; pos[v + 4] = d.y - side.y * w; pos[v + 5] = d.z - side.z * w;
      // glints travel along it; below the surface it fades out
      const g = base * (0.78 + 0.22 * Math.sin(i * 1.7 + d.y * 6)), under = clamp(1 + d.y * 2.2, 0.12, 1);
      for (let k = 0; k < 8; k += 4) { col[c + k] = lerp(g, 1, red); col[c + k + 1] = lerp(g * 1.01, 0.32, red); col[c + k + 2] = lerp(g * 0.98, 0.22, red); col[c + k + 3] = 0.8 * under; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }
  return {
    mesh, reset, step,
    set visible(v) { mesh.visible = v; if (!v) live = false; }, get visible() { return mesh.visible; },
    // recoil after a snap: the far end goes free
    points: px, count: N,
  };
}

// The cast preview: a dotted arc and a ring on the water.
export function createArc(ctx) {
  const M = 40, g = new THREE.CircleGeometry(1, 10), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
  const dots = new THREE.InstancedMesh(g, mat, M); dots.frustumCulled = false; dots.renderOrder = 7; dots.layers.set(ctx.LAYER_NOREFLECT);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(1, 1, 1) }, o: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform float t,o; uniform vec3 c;
      void main(){ float r=length(u), a=atan(u.y,u.x), w=fwidth(r)*1.2+.012;
        float ring=1.-smoothstep(w,w*2.,abs(r-.8)); ring*=smoothstep(-.1,.1,sin(a*3.+t*1.6)+.72);
        float p=fract(t*.8), pulse=(1.-smoothstep(w,w*2.5,abs(r-p*.75)))*(1.-p)*.6; float dot=1.-smoothstep(.05,.07+w,r);
        gl_FragColor=vec4(c,(ring+pulse+dot*.9)*o); if(gl_FragColor.a<.004) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 7; ring.layers.set(ctx.LAYER_NOREFLECT);
  const root = new THREE.Group(); root.add(dots, ring); root.visible = false; ctx.scene.add(root);
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), good = new THREE.Color(1, 1, 1), hot = new THREE.Color(1, 0.78, 0.3), bad = new THREE.Color(1, 0.3, 0.22);
  return {
    root, set visible(v) { root.visible = v; },
    draw(from, vel, gravity, time, target, ok, special) {
      const c = !ok ? bad : special ? hot : good; mat.color.copy(c); ringMat.uniforms.c.value.copy(c); ringMat.uniforms.t.value = ctx.time.t;
      for (let i = 0; i < M; i++) {
        const u = ((i + (ctx.time.t * 2.2) % 1) / M), t = u * time; p.set(from.x + vel.x * t, from.y + vel.y * t - gravity * t * t / 2, from.z + vel.z * t);
        const k = p.distanceTo(ctx.camera.position) * 0.0032 * (0.45 + 0.55 * u) * clamp(u * 7, 0, 1); s.setScalar(k); m.compose(p, ctx.camera.quaternion, s); dots.setMatrixAt(i, m);
      }
      dots.instanceMatrix.needsUpdate = true;
      ring.position.set(target.x, ctx.water.heightAt(target.x, target.z) + 0.05, target.z); ring.scale.setScalar(clamp(target.distanceTo(from) * 0.05, 0.45, 1.3));
    },
  };
}
