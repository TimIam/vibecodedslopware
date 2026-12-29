// Parts shared by the avatars built from geometry (Signal, Fizz, and the glass on the 3D bear).
import * as THREE from 'three';
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion();

export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
export const mat = (color, roughness = 0.7, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
export function put(parent, geo, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
export const ball = (parent, r, m, x, y, z) => put(parent, new THREE.SphereGeometry(r, 28, 20), m, x, y, z);
export function rod(parent, a, b, r, m, r2 = r) { const d = b.clone().sub(a), o = put(parent, new THREE.CylinderGeometry(r2, r, d.length(), 20), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); return o; }
// a mesh from any function of (u, v) in 0..1 that returns a point
export function surface(fn, nu, nv) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // where the surface wraps round to its own start, share the normals so no seam shows
  const n = g.attributes.normal, P = g.attributes.position;
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; if (Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)) < 1e-5) { v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  return g;
}
// a tube along points whose thickness changes on the way: r(t)
export function sweep(points, r, seg = 40, round = 12, closed = false) {
  const c = new THREE.CatmullRomCurve3(points, closed), f = c.computeFrenetFrames(seg, closed);
  return surface((a, t) => { const i = Math.round(t * seg), p = c.getPointAt(t), th = a * Math.PI * 2, w = typeof r === 'function' ? r(t) : r; return p.addScaledVector(f.normals[i], Math.cos(th) * w).addScaledVector(f.binormals[i], Math.sin(th) * w).toArray(); }, round, seg);
}
export function picture(w, h, draw, { repeat } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; }

// Clear glass: dark and tinted behind him, bright at the edge and with studio reflections in front.
export function glassMaterial(side, cut) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uOp: { value: 0 }, uCut: { value: cut }, uFront: { value: side === THREE.FrontSide ? 1 : 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uOp, uCut, uFront;
      float soft(vec2 p, vec2 c, vec2 h, float r){ vec2 d = abs(p-c)-h; return 1.0 - smoothstep(0.0, r, length(max(d,0.0))); }
      void main(){ if(vP.y < uCut) discard; vec3 N = normalize(vN), V = normalize(vV); float f = pow(1.0 - abs(dot(N,V)), 3.2);
        vec4 c;
        if(uFront < 0.5){ c = vec4(vec3(0.03,0.05,0.09), 1.0)*0.16 + vec4(0.55,0.70,0.90,1.0)*0.18*f; }
        else { vec3 R = reflect(-V, N); vec2 q = R.xy/(1.0+max(R.z,0.0));
          float key = soft(vec2(q.x + 0.16*q.y, q.y), vec2(-0.56,0.52), vec2(0.07,0.17), 0.05), key2 = soft(vec2(q.x + 0.16*q.y, q.y), vec2(-0.40,0.60), vec2(0.018,0.13), 0.04), fill = soft(q, vec2(0.62,0.10), vec2(0.035,0.26), 0.07);
          float a = clamp(0.025 + 0.62*f + 0.62*key + 0.42*key2 + 0.22*fill, 0.0, 1.0); c = vec4(vec3(0.88,0.94,1.0)*a, a); }
        gl_FragColor = c*uOp; }` });
}
// A helmet that lowers over a head: egg-shaped glass of the given half sizes, a metal collar where it is cut.
export function createHelmet(parent, { half, at, cut, metal, visor = false }) {
  const g = new THREE.Group(), shell = new THREE.Group(); g.position.set(...at); parent.add(g); shell.scale.set(...half); g.add(shell);
  const geo = new THREE.SphereGeometry(1, 72, 54), panes = [[THREE.BackSide, -5], [THREE.FrontSide, 60]].map(([side, order]) => { const m = new THREE.Mesh(geo, glassMaterial(side, cut)); m.renderOrder = order; shell.add(m); return m; });
  const k = Math.sqrt(1 - cut * cut), ring = (r, y, m) => { const t = put(g, new THREE.TorusGeometry(1, r, 16, 90), m, 0, y, 0); t.rotation.x = Math.PI / 2; t.scale.set(half[0] * k, half[2] * k, half[1]); return t; };
  ring(0.055, cut * half[1], metal); ring(0.04, cut * half[1] - 0.06, mat(0x2c3338, 0.6));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ball(g, 0.016, metal, Math.cos(a) * half[0] * k * 1.055, cut * half[1] - 0.005, Math.sin(a) * half[2] * k * 1.055); }
  let gold = null;
  if (visor) {
    const sign = picture(2048, 1024, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 2048, 1024); c.font = '900 230px system-ui, "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a1a02'; c.fillText('AFK', 1024, 500); });
    gold = new THREE.Mesh(new THREE.SphereGeometry(0.97, 64, 40, -0.15 * Math.PI, 1.3 * Math.PI, 0.1 * Math.PI, 0.6 * Math.PI), mat(0xffb52e, 0.16, 1, { envMapIntensity: 2.4, map: sign, side: THREE.DoubleSide })); shell.add(gold);
  }
  return Object.assign((on, afk = 0) => {
    g.visible = on > 0.01; for (const m of panes) m.material.uniforms.uOp.value = on; g.position.y = at[1] + (1 - on) * 0.5; g.scale.setScalar(0.8 + 0.2 * on);
    if (gold) { gold.visible = afk > 0.01; gold.rotation.x = -2.2 * (1 - afk) + 0.1; }
  }, { group: g, shell });
}

// Two-piece arms that hang from the shoulders and follow the streamer's. sides: [{ side, upper, lower }]
const NAMES = { '-1': ['RightArm', 'RightForeArm'], 1: ['LeftArm', 'LeftForeArm'] };
export function armDriver(arms, rest = 0.55) {
  for (const a of arms) { a.a = new THREE.Quaternion(); a.b = new THREE.Quaternion(); }
  return (p) => { const k = 1 - Math.exp(-p.dt * 13);
    for (const a of arms) {
      const [n0, n1] = NAMES[a.side], d0 = p.limbs?.[n0], d1 = p.limbs?.[n1];
      v.set(...(d0 || [a.side * (rest + 0.04 * p.breath), -1, 0.12])).normalize(); a.a.slerp(q.setFromUnitVectors(DOWN, v), k); a.upper.quaternion.copy(a.a);
      v.set(...(d1 || d0 || [a.side * 0.25, -1, 0.3])).normalize(); a.b.slerp(q.setFromUnitVectors(DOWN, v), k); a.lower.quaternion.copy(a.a).invert().multiply(a.b);
    } };
}
