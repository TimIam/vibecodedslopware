// Aisle of the Damned VFX: danger zones and range marks. Every shape is drawn from its exact distance field, so the edge
// on screen IS the edge in the rules, at any size: a circle, a cone (an arc attack) or a lane (a charge). One instanced
// draw call; nothing is drawn when there is nothing to warn about.
// A hostile zone is hazard red-orange with a caution-striped rim over a dark keyline (so it reads on grass, sand and pale
// tile, day and night) and fills from its source to its rim: when the fill touches the rim, the blow lands.
import * as THREE from 'three';
import { cR, cG, cB, POOL_U } from './vfx-pool.js';
import { LAND_U, LAND_GLSL } from './land-lift.js';
const VERT = /* glsl */`${LAND_GLSL}
attribute vec4 iA;   // x, z, facing, kind (0 circle, 1 cone, 2 lane)
attribute vec4 iB;   // radius or length, half angle or half width, start (lane: metres behind), fill 0..1
attribute vec4 iC;   // colour, opacity
attribute vec4 iD;   // hostile 0..1, time, pulse, y
uniform float uBias;
varying vec2 vP; varying vec4 vA, vB, vC, vD;
void main() {
  vA = iA; vB = iB; vC = iC; vD = iD; vec2 p;
  float R = iB.x + 0.7;
  if (iA.w > 1.5) p = vec2(position.x * 2.0 * (iB.y + 0.7), mix(-iB.z - 0.7, R, position.y + 0.5)); else p = position.xy * 2.0 * R;
  vP = p; float s = sin(iA.z), c = cos(iA.z);
  vec3 q = vec3(iA.x + p.x * c + p.y * s, iD.w, iA.y - p.x * s + p.y * c); q.y += landLift(q.xz);
  vec4 mv = viewMatrix * vec4(q, 1.0); if (projectionMatrix[3][3] > 0.5) mv.z += uBias; else if (mv.z < -0.01) mv.xyz *= 1.0 - min(uBias, -mv.z * 0.5) / -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uGhost; uniform vec3 uLight;
varying vec2 vP; varying vec4 vA, vB, vC, vD;
void main() {
  float d, f, along; vec2 p = vP; float r = length(p);
  if (vA.w < 0.5) { d = r - vB.x; f = r / vB.x; along = atan(p.x, p.y) * vB.x; }
  else if (vA.w < 1.5) {
    float an = abs(atan(p.x, p.y)); vec2 e = vec2(sin(vB.y), cos(vB.y)); vec2 q = vec2(abs(p.x), p.y);
    float side = an < vB.y ? -abs(q.x * e.y - q.y * e.x) * step(0.0, dot(q, e)) - r * step(dot(q, e), 0.0) : (dot(q, e) > 0.0 ? abs(q.x * e.y - q.y * e.x) : r);
    d = max(side, r - vB.x); f = r / vB.x; along = abs(r - vB.x) < 0.5 ? atan(p.x, p.y) * vB.x : r;
  } else { d = max(abs(p.x) - vB.y, max(p.y - vB.x, -vB.z - p.y)); f = clamp(p.y / vB.x, 0.0, 1.0); along = p.y > vB.x - 0.4 ? p.x : p.y; }
  float w = fwidth(d) + 0.004, host = vD.x, tt = vD.y;
  if (d > 0.22) discard;
  float in0 = smoothstep(w, -w, d), rimW = mix(0.07, 0.24, host), rim = in0 * smoothstep(-rimW - w, -rimW + w, d), key = smoothstep(0.17 + w, 0.17 - w, d) * smoothstep(-rimW - 0.1 - w, -rimW - 0.1 + w, d);
  float filled = smoothstep(0.02, -0.02, f - vB.w), front = smoothstep(0.075, 0.0, vB.w - f) * filled;
  float stripe = smoothstep(0.42, 0.5, abs(fract(along * 0.72 - tt * 0.5) - 0.5) * 2.0);
  vec3 ink = vec3(0.05, 0.012, 0.02), c = vC.rgb;
  // hatching inside, so the zone reads without hiding who stands in it
  float hatch = smoothstep(0.7, 0.8, abs(fract(p.x * 0.55 + tt * 0.1) - 0.5) * 2.0);
  float body = in0 * mix(0.05, 0.17 + 0.1 * hatch + filled * 0.17 + front * 0.4, host) * (1.0 + 0.3 * vD.z) * clamp(dot(uLight, vec3(0.4)), 0.45, 1.0);   // the fill is thinner in the dark, where the same paint looks twice as strong
  vec3 col = mix(c * 0.8, mix(c, vec3(1.0, 0.75, 0.3), 0.5), front * host);
  float a = body;
  float ka = key * mix(0.3, 0.82, host); col = mix(col, ink, ka); a = max(a, ka);
  vec3 rc = mix(c, mix(mix(c, vec3(1.0, 0.86, 0.42), 0.8) * 1.15, c * 0.85, stripe), host);
  col = mix(col, rc, rim); a = max(a, rim * mix(0.6, 0.96, host)); a *= vC.a;
  if (uGhost > 0.5) a = min(a, max(ka, rim)) * 0.62 * host;   // behind tall grass, a rock or a body: only the rim, fainter, but never gone
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;
export function createZones({ cap = 48, order = 7 } = {}) {
  const base = new THREE.PlaneGeometry(1, 1, 14, 14), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const at = ['iA', 'iB', 'iC', 'iD'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }), [A, B, C, D] = at.map(a => a.array);
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uBias: { value: 0.6 }, uGhost: { value: 0 }, uLight: POOL_U.uLight, ...LAND_U }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  const gm = mesh.material.clone(); gm.uniforms.uGhost.value = 1; gm.uniforms.uLight = POOL_U.uLight; Object.assign(gm.uniforms, LAND_U); gm.depthFunc = THREE.GreaterDepth; const ghost = new THREE.Mesh(geo, gm);   // the part of a danger zone's rim that something hides
  for (const m of [mesh, ghost]) { m.frustumCulled = false; m.renderOrder = order; m.name = 'vfx-zones'; m.raycast = () => {}; }
  mesh.add(ghost); mesh.matrixAutoUpdate = ghost.matrixAutoUpdate = false;
  let n = 0;
  const add = (kind, x, z, f, r, q, back, fill, c, a, host, time, pulse) => { if (n >= cap) return; const o = n++ * 4; A[o] = x; A[o + 1] = z; A[o + 2] = f; A[o + 3] = kind; B[o] = r; B[o + 1] = q; B[o + 2] = back; B[o + 3] = fill; C[o] = cR(c); C[o + 1] = cG(c); C[o + 2] = cB(c); C[o + 3] = a; D[o] = host; D[o + 1] = time; D[o + 2] = pulse; D[o + 3] = 0.09; };
  return {
    mesh, get count() { return n; }, begin() { n = 0; },
    circle: (x, z, r, fill, c, a, host, time, pulse = 0) => add(0, x, z, 0, r, 0, 0, fill, c, a, host, time, pulse),
    cone: (x, z, f, r, half, fill, c, a, host, time, pulse = 0) => add(1, x, z, f, r, half, 0, fill, c, a, host, time, pulse),
    lane: (x, z, f, len, half, back, fill, c, a, host, time, pulse = 0) => add(2, x, z, f, len, half, back, fill, c, a, host, time, pulse),
    upload() { geo.instanceCount = n; mesh.visible = n > 0; if (n) for (const a of at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } },
  };
}
