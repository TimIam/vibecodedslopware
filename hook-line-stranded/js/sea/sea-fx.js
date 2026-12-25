// Wake ribbon, bow spray and gulls. Everything here lives on layer 1 (not in reflections).
import * as THREE from 'three';
import { clamp, damp, smooth } from '../core/util.js';
import { softTexture } from './sea-kit.js';

const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.07+7.3;a*=.5;}return s;}`;

export function createWake(ctx, { length = 5, width = 2 } = {}) {
  const N = 90, C = 9, pos = new Float32Array(N * C * 3), uv = new Float32Array(N * C * 2), life = new Float32Array(N * C), idx = [];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j, b = a + C; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('life', new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { t: { value: 0 }, light: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'attribute float life;varying vec2 u;varying float l;varying vec3 w;void main(){u=uv;l=life;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;varying float l;varying vec3 w;uniform float t;uniform vec3 light;${NOISE}
void main(){ // u.x -1..1 across, u.y age 0..1
  float a=u.y,wob=(fbm(w.xz*.5)-.47),x=abs(u.x+wob*(.12+a*.7)),f=fbm(w.xz*1.5+vec2(0.,t*.12)),f2=fbm(w.xz*5.-t*.1),f3=fbm(w.xz*.38+3.);
  float mid=smoothstep(.62+.2*a,.0,x)*pow(1.-smoothstep(.0,.9,a),1.8)*(.62+.8*f3);
  float feather=.5+.5*sin(a*150.-x*22.+f*7.);                               // short crests peeling off the V
  float arm=smoothstep(.3,.0,abs(x-.78))*pow(1.-a,2.6)*feather*smoothstep(.3,.62,f3+.12*(1.-a));
  float cover=clamp(mid*1.1+arm*.75,0.,1.3), vein=1.-smoothstep(.0,.2,abs(f-.47)), cell=mix(vein*.9,smoothstep(.36,.66,f*.55+f2*.5),clamp(cover*1.3-.3,0.,1.));
  float o=(cell*smoothstep(.02,.75,cover)*.85+smoothstep(.0,1.1,cover)*.16)*l; if(o<.01)discard;
  gl_FragColor=vec4(light*(.72+.4*f2),o);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.layers.set(ctx.LAYER_NOREFLECT); mesh.renderOrder = 3;
  const trail = []; let gap = 0; const last = new THREE.Vector3(1e9, 0, 0);
  return {
    mesh,
    reset() { trail.length = 0; last.set(1e9, 0, 0); },
    // sx,sz: stern on the surface; dx,dz: unit heading
    update(dt, t, sx, sz, dx, dz, speed, wantLight) {
      const step = 0.9 + length * 0.05; gap = Math.hypot(sx - last.x, sz - last.z);
      if (gap > 60) trail.length = 0;
      if (gap > step) { trail.unshift({ x: sx, z: sz, dx, dz, age: 0, v: speed }); last.set(sx, 0, sz); if (trail.length > N - 1) trail.pop(); }
      const LIFE = 9; for (const p of trail) p.age += dt; while (trail.length && trail[trail.length - 1].age > LIFE) trail.pop();
      const w = ctx.water;
      for (let i = 0; i < N; i++) {
        const p = i === 0 ? { x: sx, z: sz, dx, dz, age: 0, v: speed } : trail[Math.min(i - 1, trail.length - 1)] || { x: sx, z: sz, dx, dz, age: LIFE, v: 0 };
        const a = p.age / LIFE, half = width * 0.55 + p.age * (0.45 + p.v * 0.13), k = smooth(1.2, 6, p.v) * smooth(1, 0.85, a) * (i === 0 ? 0 : 1);
        for (let j = 0; j < C; j++) {
          const s = j / (C - 1) * 2 - 1, q = i * C + j, x = p.x + p.dz * s * half, z = p.z - p.dx * s * half;
          pos[q * 3] = x; pos[q * 3 + 2] = z; pos[q * 3 + 1] = (k > 0.001 ? w.heightAt(x, z, t) : 0) + 0.035 + 0.02 * smooth(1, 0.7, Math.abs(Math.abs(s) - 0.86) * 5);
          uv[q * 2] = s; uv[q * 2 + 1] = a; life[q] = k;
        }
      }
      for (const k of ['position', 'uv', 'life']) g.attributes[k].needsUpdate = true;
      mat.uniforms.t.value = t; if (wantLight) mat.uniforms.light.value.copy(wantLight);
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

export function createSpray(ctx, max = 1400) {
  const pos = new Float32Array(max * 3), dat = new Float32Array(max * 3), vel = new Float32Array(max * 3), life = new Float32Array(max * 2); let head = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: softTexture() }, light: { value: new THREE.Color(1, 1, 1) }, h: { value: 900 } },
    vertexShader: 'attribute vec3 dat;varying float a;varying float s;uniform float h;void main(){a=dat.x;s=dat.z;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(dat.y*h*projectionMatrix[1][1]*.5/max(.1,-p.z),0.,260.);if(a<=0.)gl_Position=vec4(2.);}',
    fragmentShader: `varying float a;varying float s;uniform sampler2D map;uniform vec3 light;${NOISE}
void main(){vec2 p=gl_PointCoord-.5;float c=cos(s*20.),q=sin(s*20.);p=mat2(c,-q,q,c)*p;float m=texture2D(map,gl_PointCoord).a*smoothstep(.38,.72,fbm(p*9.+s*31.)+.1);float o=m*a;if(o<.01)discard;gl_FragColor=vec4(light,o);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = new THREE.Points(g, mat); mesh.frustumCulled = false; mesh.layers.set(ctx.LAYER_NOREFLECT); mesh.renderOrder = 6;
  const R = (a, b) => a + Math.random() * (b - a);
  return {
    mesh,
    emit(x, y, z, vx, vy, vz, size, ttl) { const i = head; head = (head + 1) % max; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); dat.set([0.8, size, Math.random()], i * 3); life[i * 2] = ttl; life[i * 2 + 1] = ttl; },
    burst(x, y, z, n, power) { for (let i = 0; i < n; i++) { const a = R(0, 6.283), r = R(0.2, 1) * power; this.emit(x, y, z, Math.cos(a) * r, R(0.6, 1.5) * power, Math.sin(a) * r, R(0.15, 0.6) * (0.6 + power * 0.12), R(0.5, 1.2)); } },
    update(dt, light) {
      for (let i = 0; i < max; i++) {
        if (life[i * 2] <= 0) { dat[i * 3] = 0; continue; }
        life[i * 2] -= dt; const k = i * 3, q = life[i * 2] / life[i * 2 + 1];
        vel[k + 1] -= 9.2 * dt; const d = Math.exp(-1.1 * dt); vel[k] *= d; vel[k + 2] *= d;
        pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt; if (pos[k + 1] < -0.4) life[i * 2] = 0;
        dat[k] = clamp(q * 1.6) * 0.62; dat[k + 1] *= 1 + dt * 0.9;
      }
      g.attributes.position.needsUpdate = g.attributes.dat.needsUpdate = true; mat.uniforms.h.value = ctx.renderer.domElement.height; if (light) mat.uniforms.light.value.copy(light);
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

// brightness of white foam under the present sky
const L = new THREE.Color();
export function foamLight(ctx) {
  const n = ctx.sky?.preset?.night ?? 0, s = ctx.sky?.sunColor; L.setRGB(1, 1, 1); if (s) { const m = Math.max(s.r, s.g, s.b, 0.001); L.setRGB(0.55 + 0.45 * s.r / m, 0.55 + 0.45 * s.g / m, 0.55 + 0.45 * s.b / m); }
  return L.multiplyScalar(0.95 - n * 0.72);
}

// A flock circling a fishing ground. Three-part wings, dives now and then.
let gullGeo;
function gullGeometry() {
  if (gullGeo) return gullGeo;
  const v = [], c = [], tri = (a, b, d, col) => { v.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(...(Array.isArray(col[0]) ? col[i] : col)); }, W = [0.92, 0.93, 0.95], G = [0.52, 0.56, 0.62], K = [0.05, 0.05, 0.06], O = [0.9, 0.55, 0.1];
  const ring = [[0.34, 0.012], [0.27, 0.05], [0.12, 0.085], [-0.08, 0.08], [-0.24, 0.035], [-0.3, 0.012]], S = 7;
  for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < S; j++) { const p = (q, a) => [Math.cos(a) * q[1], Math.sin(a) * q[1], q[0]], a0 = j / S * 6.283, a1 = (j + 1) / S * 6.283, col = i === 0 ? O : W; tri(p(ring[i], a0), p(ring[i + 1], a0), p(ring[i + 1], a1), col); tri(p(ring[i], a0), p(ring[i + 1], a1), p(ring[i], a1), col); }
  tri([-0.09, 0, -0.42], [0.09, 0, -0.42], [0, 0.02, -0.22], W);
  for (const s of [-1, 1]) { const A = [s * 0.05, 0.03, 0.13], B = [s * 0.05, 0.03, -0.1], C = [s * 0.36, 0.05, 0.17], D = [s * 0.36, 0.05, -0.04], E = [s * 0.72, 0.02, -0.02]; tri(A, C, B, G); tri(B, C, D, G); tri(C, E, D, [G, K, G]); }
  gullGeo = new THREE.BufferGeometry(); gullGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gullGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); gullGeo.computeVertexNormals(); gullGeo.userData.shared = true; return gullGeo;
}
export function createFlock(ctx, count = 40) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), tU = { value: 0 };
  mat.onBeforeCompile = s => { s.uniforms.uT = tU; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph=float(gl_InstanceID)*1.7, gl=smoothstep(-.2,.5,sin(uT*.35+ph)), w=max(0.,abs(position.x)-.05);
    transformed.y+=w*(sin(uT*7.+ph)*.75*gl+.12)+max(0.,w-.31)*sin(uT*7.+ph-.9)*.55*gl;`); };
  const mesh = new THREE.InstancedMesh(gullGeometry(), mat, count), o = new THREE.Object3D(), birds = []; mesh.frustumCulled = false;
  for (let i = 0; i < count; i++) birds.push({ r: 7 + Math.random() * 26, h: 6 + Math.random() * 15, a: Math.random() * 6.283, v: (0.16 + Math.random() * 0.16) * (Math.random() < 0.75 ? 1 : -1), s: 1 + Math.random() * 0.45, d: Math.random() * 40, x: 0, z: 0, on: 0 });
  o.rotation.order = 'YXZ';
  return { mesh,
    // homes: [{x,z,n}] how many birds each ground gets
    update(dt, t, homes, onDive) {
      tU.value = t; let q = 0;
      for (const h of homes) for (let i = 0; i < h.n && q < count; i++, q++) {
        const b = birds[q]; b.a += b.v * dt; if (Math.hypot(b.x - h.x, b.z - h.z) > 1) { b.x = h.x; b.z = h.z; }
        const cyc = (t + b.d) % 22, dive = cyc < 2.4 ? Math.sin(cyc / 2.4 * Math.PI) : 0; if (dive > 0.985 && !b.hit) { b.hit = true; onDive?.(b.x + Math.cos(b.a) * b.r, b.z + Math.sin(b.a) * b.r); } if (!dive) b.hit = false;
        o.position.set(b.x + Math.cos(b.a) * b.r, b.h * (1 - Math.pow(dive, 0.8) * 0.97) + Math.sin(t * 0.7 + b.d) * 0.8, b.z + Math.sin(b.a) * b.r);
        o.rotation.set(dive ? Math.cos(cyc / 2.4 * Math.PI) * 0.8 : 0, Math.atan2(-Math.sin(b.a) * b.v, Math.cos(b.a) * b.v), -Math.sign(b.v) * 0.35); o.scale.setScalar(b.s * 1.25); o.updateMatrix(); mesh.setMatrixAt(q, o.matrix);
      }
      mesh.count = q; mesh.instanceMatrix.needsUpdate = true;
    } };
}
