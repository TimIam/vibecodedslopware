// Animal building kit: lofted parts with vertex colour, a tiny skeleton, and one instanced draw per species.
// Every animal of a species is one instance; bone matrices live in a float texture that is written once per frame.
// Convention: nose +Z, up +Y, metres.
import * as THREE from 'three';
import { smooth } from '../core/util.js';

const tmpC = new THREE.Color();
export const hex = h => { tmpC.set(h); return [tmpC.r, tmpC.g, tmpC.b]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
// what the fragment shader adds on top of the vertex colour
export const KIND = { plain: 0, feather: 1, blade: 2, skin: 3, fur: 4, wet: 5, scute: 6, scales: 7, spots: 8, glow: 9, shell: 10 };

const cr = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const fn = (v, d) => typeof v === 'function' ? v : () => (v === undefined ? d : v);

// weights along an axis: joints = [[at, bone], ...] in walking order (dir = +1 or -1 along the axis)
export function chain(axis, dir, joints, width) {
  return P => {
    const v = P[axis] * dir; let j = 0;
    while (j < joints.length - 1 && v > joints[j + 1][0] * dir - width) j++;
    if (!j) return [joints[0][1], joints[0][1], 0];
    const at = joints[j][0] * dir;
    return [joints[j - 1][1], joints[j][1], smooth(at - width, at + width, v)];
  };
}

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.mat = []; this.skin = []; this.idx = []; }
  _part(P, C, U, M, S, I) {
    // smooth normals inside the part
    const N = P.map(() => [0, 0, 0]);
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i], I[i + 1], I[i + 2]], n = cross(sub(P[b], P[a]), sub(P[c], P[a]));
      for (const k of [a, b, c]) { N[k][0] += n[0]; N[k][1] += n[1]; N[k][2] += n[2]; }
    }
    const base = this.pos.length / 3;
    P.forEach((p, i) => { this.pos.push(...p); this.nor.push(...norm(N[i])); this.col.push(...C[i]); this.uv.push(...U[i]); this.mat.push(...M[i]); const s = S[i]; this.skin.push(...(typeof s === 'number' ? [s, s, 0] : s)); });
    for (const i of I) this.idx.push(base + i);
  }
  // Tube through keys [{ p, w, h, d?, n? }] (half width, half height up, half depth down, superellipse power).
  // ref: which way "width" points. color(t, a, P, s) with a = angle, s = sin(a) (1 = top).
  loft({ keys, seg = 16, nv = 12, ref = [1, 0, 0], color, bone = 0, rough = 0.7, kind = 0, amt = 1, shape, cap = true, uv }) {
    const K = keys.length, P = [], C = [], U = [], M = [], S = [], I = [];
    const colF = fn(color, [1, 1, 1]), boneF = fn(bone, 0), roF = fn(rough, 0.7), at = i => keys[Math.max(0, Math.min(K - 1, i))];
    const sample = t => {
      const x = t * (K - 1), i = Math.min(K - 2, Math.floor(x)), f = x - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const g = (k, def) => cr(a[k] ?? def(a), b[k] ?? def(b), c[k] ?? def(c), d[k] ?? def(d), f);
      return { p: [0, 1, 2].map(k => cr(a.p[k], b.p[k], c.p[k], d.p[k], f)), w: Math.max(2e-4, g('w')), h: Math.max(2e-4, g('h', q => q.w)), d: Math.max(2e-4, g('d', q => q.h ?? q.w)), n: g('n', () => 2) };
    };
    const push = (p, t, a, s, along, around) => { P.push(p); C.push(colF(t, a, p, s)); S.push(boneF(p, t)); U.push(uv ? uv(p, t, a) : [along, around]); M.push([roF(t, a, p, s), kind, amt]); };
    let along = 0, prev = null;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, k = sample(t), e = 1e-3, k0 = sample(Math.max(0, t - e)), k1 = sample(Math.min(1, t + e));
      const T = norm(sub(k1.p, k0.p)), dr = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
      const side = norm([ref[0] - T[0] * dr, ref[1] - T[1] * dr, ref[2] - T[2] * dr]), up = cross(T, side);
      if (prev) along += Math.hypot(...sub(k.p, prev)); prev = k.p;
      const girth = (k.w + (k.h + k.d) / 2) / 2;
      for (let j = 0; j < nv; j++) {
        const a = j / nv * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 2 / k.n;
        const x = k.w * Math.sign(c) * Math.pow(Math.abs(c), q), y = (s > 0 ? k.h : k.d) * Math.sign(s) * Math.pow(Math.abs(s), q);
        let p = [0, 1, 2].map(m => k.p[m] + side[m] * x + up[m] * y);
        if (shape) p = shape(p, t, a, s) || p;
        push(p, t, a, s, along, (a > Math.PI ? a - Math.PI * 2 : a) * girth);
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < nv; j++) {
      const a = i * nv + j, b = i * nv + (j + 1) % nv, c = a + nv, d = b + nv;
      I.push(a, b, c, b, d, c);
    }
    if (cap) for (const [r, t] of [[0, 0], [seg, 1]]) {
      const o = P.length, k = sample(t); push([...k.p], t, 0, 0, t ? along : 0, 0);
      for (let j = 0; j < nv; j++) { const a = r * nv + j, b = r * nv + (j + 1) % nv; t ? I.push(a, b, o) : I.push(b, a, o); }
    }
    this._part(P, C, U, M, S, I); return this;
  }
  ball({ p, r, color, bone = 0, rough = 0.15, kind = 0, seg = 8, nv = 10, amt = 1 }) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r], keys = [];
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + Math.PI * i / 6; keys.push({ p: [p[0], p[1], p[2] + Math.sin(a) * rz], w: Math.cos(a) * rx, h: Math.cos(a) * ry }); }
    return this.loft({ keys, seg, nv, color, bone, rough, kind, amt });
  }
  // Thin curved sheet: a feather, fin or flap. from/to: ends; wide: direction of the width; w(t) half width.
  blade({ from, to, wide, w, up = [0, 1, 0], sag = 0, cup = 0, seg = 6, nw = 4, color, bone = 0, rough = 0.6, kind = KIND.blade, amt = 1, sweep }) {
    const P = [], C = [], U = [], M = [], S = [], I = [], wF = fn(w, 0.01), colF = fn(color, [1, 1, 1]), boneF = fn(bone, 0);
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= nw; j++) {
      const t = i / seg, s = j / nw * 2 - 1, ww = wF(t) * s, y = Math.sin(t * Math.PI) * sag - cup * s * s * wF(t), sw = sweep ? sweep(t) : 0;
      const p = [0, 1, 2].map(k => from[k] + (to[k] - from[k]) * t + wide[k] * (ww + sw) + up[k] * y);
      P.push(p); C.push(colF(t, s, p)); U.push([t, s]); M.push([rough, kind, amt]); S.push(boneF(p, t));
      if (i < seg && j < nw) { const a = i * (nw + 1) + j; I.push(a, a + 1, a + nw + 1, a + 1, a + nw + 2, a + nw + 1); }
    }
    this._part(P, C, U, M, S, I); return this;
  }
  // everything added by make(b) appears twice, the second time mirrored to -x with its bones renamed
  mirror(make, bones = {}) {
    const b = new Builder(); make(b);
    const m = i => bones[i] ?? i, base0 = this.pos.length / 3, n = b.pos.length / 3;
    for (const f of [1, -1]) {
      for (let i = 0; i < b.pos.length; i += 3) {
        this.pos.push(b.pos[i] * f, b.pos[i + 1], b.pos[i + 2]); this.nor.push(b.nor[i] * f, b.nor[i + 1], b.nor[i + 2]);
        this.skin.push(f > 0 ? b.skin[i] : m(b.skin[i]), f > 0 ? b.skin[i + 1] : m(b.skin[i + 1]), b.skin[i + 2]);
      }
      for (const k of ['col', 'uv', 'mat']) for (const v of b[k]) this[k].push(v);
      const base = base0 + (f > 0 ? 0 : n);
      for (let i = 0; i < b.idx.length; i += 3) f > 0 ? this.idx.push(base + b.idx[i], base + b.idx[i + 1], base + b.idx[i + 2]) : this.idx.push(base + b.idx[i], base + b.idx[i + 2], base + b.idx[i + 1]);
    }
    return this;
  }
  geometry() {
    const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3));
    g.setAttribute('aUv', f(this.uv, 2)); g.setAttribute('aMat', f(this.mat, 3)); g.setAttribute('aSkin', f(this.skin, 3));
    g.setIndex(this.idx); g.userData.shared = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return g;
  }
}

const VERT_HEAD = /* glsl */`
uniform highp sampler2D uBones; uniform float uBoneCount;
attribute vec3 aSkin;
mat4 lifeBone(float b){ int x=int(b+0.5)*3, y=gl_InstanceID;
  vec4 r0=texelFetch(uBones,ivec2(x,y),0), r1=texelFetch(uBones,ivec2(x+1,y),0), r2=texelFetch(uBones,ivec2(x+2,y),0);
  return mat4(r0.x,r1.x,r2.x,0., r0.y,r1.y,r2.y,0., r0.z,r1.z,r2.z,0., r0.w,r1.w,r2.w,1.); }
mat4 lifeSkin(){ return lifeBone(aSkin.x)*(1.-aSkin.z)+lifeBone(aSkin.y)*aSkin.z; }
`;
const FRAG_HEAD = /* glsl */`
varying vec2 vLuv; flat varying vec3 vLmat; varying vec3 vLrest; flat varying vec4 vLtint;
float lh1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float lh3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float ln3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(lh3(i),lh3(i+vec3(1,0,0)),f.x),mix(lh3(i+vec3(0,1,0)),lh3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(lh3(i+vec3(0,0,1)),lh3(i+vec3(1,0,1)),f.x),mix(lh3(i+vec3(0,1,1)),lh3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 lvor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=vec2(lh1(i+g),lh1(i+g+17.3)); float d=length(g+o*.8+.1-f); if(d<a){b=a;a=d;id=lh1(i+g+5.1);} else if(d<b) b=d; }
  return vec3(a,b-a,id); }
vec3 lifeBump(vec3 p, vec3 N, float h, float fd){ vec3 sx=dFdx(p), sy=dFdy(p); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*fd;
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g); }
void lifeDetail(inout vec3 c, inout float ro, inout float h, inout vec3 em){
  float k=vLmat.y, amt=vLmat.z; ro=vLmat.x; h=0.;
  float px=length(fwidth(vLrest));                       // metres per pixel: fine detail fades out with distance
  float big=ln3(vLrest*23.), fine=ln3(vLrest*140.);
  if(k<.5){ c*=.9+.2*fine; }
  else if(k<1.5){                                         // body feathers: overlapping rounded tips
    float s=.0105*amt, keep=1.-smoothstep(s*.25,s*.9,px);
    vec2 q=vLuv/s+(vec2(ln3(vLrest/s*.9),ln3(vLrest/s*.9+31.))-.5)*.7; float r=floor(q.x), fx=fract(q.x), fy=fract(q.y+.5*mod(r,2.))-.5;
    float l=length(vec2(fx*.92,fy*1.15)); l=l>.66? length(vec2(fx-1.,(.5-abs(fy))*1.15)):l;
    float edge=smoothstep(.42,.66,l);
    float barb=ln3(vec3(vLuv.x*160.,vLuv.y*900.,3.));
    float lum=dot(c,vec3(.33)), k1=mix(.26,.07,smoothstep(.1,.6,lum));
    c*=mix(1.,(1.-k1*edge)*(.93+.14*barb),keep)*(.93+.14*big); c+=.012*edge*keep*(1.-smoothstep(.02,.08,lum)); h=(1.-smoothstep(.2,.62,l))*s*.045*keep+barb*s*.045*keep; }
  else if(k<2.5){                                         // one flight feather
    float a=abs(vLuv.y), keep=1.-smoothstep(.0012,.005,px);
    float barb=sin((a*2.2+vLuv.x*7.)*42.)*.5+.5, sh=1.-smoothstep(.02,.07,a);
    c*=1.+keep*(.12*(barb-.5)); c=mix(c,c*.55+.02,sh*.7*keep); c*=1.-.22*smoothstep(.72,1.,a); h=sh*.0008*keep; }
  else if(k<3.5){ float n=ln3(vLrest*60.)*.6+fine*.4; c*=.78+.44*n; ro+=(n-.5)*.2; h=n*.0016*amt*(1.-smoothstep(.004,.02,px)); }
  else if(k<4.5){                                         // short wet-look fur, blotched
    float hair=ln3(vec3(vLuv.x*90.,vLuv.y*520.,1.)), b=ln3(vLrest*vec3(26.,30.,19.)/amt)*.6+ln3(vLrest*61./amt)*.4;
    c*=mix(1.,.42,smoothstep(.54,.68,b)); c*=mix(1.,1.45,smoothstep(.40,.28,b));
    float keep=1.-smoothstep(.001,.005,px); c*=1.+(hair-.5)*.5*keep; h=hair*.0012*keep; ro+=(b-.5)*.15; }
  else if(k<5.5){ c*=.93+.14*big; ro+=(fine-.5)*.08; }
  else if(k<6.5){                                         // turtle shell: uv = along, across in -1..1
    vec2 q=vLuv; float a=abs(q.y), e, cx, id, mid=.30+.05*cos(q.x*15.7);
    float wob=(ln3(vLrest*30.)-.5)*.05;
    if(a<mid){ cx=(q.x+1.)*2.5+wob; e=min(.5-abs(fract(cx)-.5),(mid-a)*2.6); id=floor(cx); }
    else if(a<.83){ cx=(q.x+1.)*2.+.5+wob+(a-.3)*.35*q.x; e=min(.5-abs(fract(cx)-.5),min((a-mid)*2.6,(.83-a)*2.6)); id=floor(cx)+9.; }
    else { cx=(atan(q.y,q.x)/6.2832+.5)*25.; e=min(.5-abs(fract(cx)-.5),(a-.83)*3.); id=floor(cx)+30.; }
    float g=smoothstep(.0,.075,e);
    vec2 r=vec2(fract(cx)-.5,a-.55); float st=ln3(vec3(atan(r.y,r.x)*5.,length(r)*2.,id*7.));
    c*=.62+.95*st*st+.2*big; c=mix(vec3(.30,.23,.11),c,smoothstep(.0,.05,e)*.75+.25); c*=mix(.55,1.,g); h=g*.004+st*.0008; ro=mix(.6,ro,g); }
  else if(k<7.5){                                         // scaly hide with pale seams
    vec3 v=lvor(vLuv/(.02*amt)); float keep=1.-smoothstep(.004*amt,.014*amt,px), g=smoothstep(.02,.16,v.y);
    c=mix(c, mix(c*2.6+.05,c*(.7+.6*v.z),g),keep); h=g*.0022*amt*keep; }
  else if(k<8.5){                                         // pale rings and spots on a dark back
    vec3 v=lvor(vLuv/(.062*amt)); float s=.17+.15*v.z, sp=smoothstep(s+.04,s-.02,v.x);
    c=mix(c*(.82+.36*big),vec3(.62,.66,.62),sp*.9*step(.12,v.z)); }
  else if(k<9.5){ em=c*amt; }
  else {                                                  // crab carapace: grain, freckles, polish on the high spots
    float n=ln3(vLrest*210.), b=ln3(vLrest*70.), f=smoothstep(.62,.78,ln3(vLrest*330.+9.));
    c*=.72+.4*b+.2*n; c=mix(c,c*.35,f*.55); ro=clamp(ro+(n-.5)*.3,.12,1.); h=(n*.0004+b*.0008)*amt; }
}`;

function patch(mat, uniforms, lit) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    let v = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}\n${lit ? 'attribute vec2 aUv; attribute vec3 aMat; varying vec2 vLuv; flat varying vec3 vLmat; varying vec3 vLrest; flat varying vec4 vLtint;' : ''}`)
      .replace('#include <begin_vertex>', 'vec3 transformed=(lifeSkin()*vec4(position,1.)).xyz;');
    if (lit) {
      v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(mat3(lifeSkin())*normal); vLuv=aUv; vLmat=aMat; vLrest=position; vLtint=texelFetch(uBones,ivec2(int(uBoneCount+.5)*3,gl_InstanceID),0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat lRo,lH; vec3 lEm=vec3(0.); lifeDetail(diffuseColor.rgb,lRo,lH,lEm); diffuseColor.rgb*=vLtint.rgb; lRo*=vLtint.a;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(lRo,.04,1.);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=lifeBump(-vViewPosition,normal,lH,faceDirection);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=lEm;');
    }
    sh.vertexShader = v;
  };
  mat.customProgramCacheKey = () => lit ? 'life-lit' : 'life-depth';
}

// Where the player is looking from; animals behind the camera or past their herd's `reach` are not drawn.
export const eyeView = { on: false, x: 0, y: 0, z: 0, fx: 0, fz: 1, cos: 0 };

// bones: [{ parent, p:[x,y,z] }] (parents first). One draw call for up to `max` animals.
export class Herd {
  constructor(geometry, bones, max, { shadow = true, side = THREE.DoubleSide, reach = 1e4, mirrored = true } = {}) {
    this.B = bones.length; this.max = max; this.n = 0; this.reach = reach; this.last = [];
    this.width = this.B * 3 + 1;
    this.data = new Float32Array(this.width * 4 * max);
    this.tex = new THREE.DataTexture(this.data, this.width, max, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    const uniforms = { uBones: { value: this.tex }, uBoneCount: { value: this.B } };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 0.7, metalness: 0 });
    patch(mat, uniforms, true);
    this.geometry = geometry; geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, mat); this.mesh.frustumCulled = false; this.mesh.raycast = () => {};
    this.mesh.castShadow = shadow; this.mesh.receiveShadow = true;
    if (!mirrored) this.mesh.layers.set(1); // small or submerged: no need to draw it again in the water reflection
    if (shadow) { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); patch(d, uniforms, false); this.mesh.customDepthMaterial = d; }
    this.off = bones.map(b => b.parent === undefined || b.parent < 0 ? b.p : sub(b.p, bones[b.parent].p));
    this.bones = bones; this.world = new Float32Array(this.B * 12);
    this.r = new Float32Array(this.B * 3); // pose scratch: rx, ry, rz per bone; rotation is Rz * Ry * Rx
    this.s = new Float32Array(this.B).fill(1);
  }
  begin() { this.n = 0; this.last.length = 0; }
  rot(b, x = 0, y = 0, z = 0) { this.r[b * 3] = x; this.r[b * 3 + 1] = y; this.r[b * 3 + 2] = z; return this; }
  // same joint on both sides: l is the +X bone, r the mirrored one
  pair(l, r, x = 0, y = 0, z = 0) { return this.rot(l, x, y, z).rot(r, x, -y, -z); }
  // write one animal with the current pose, then clear the pose. pitch > 0 lifts the nose, roll > 0 dips the +X side
  put(x, y, z, yaw = 0, pitch = 0, roll = 0, size = 1, tr = 1, tg = 1, tb = 1, gloss = 1) {
    this.last.push(x, y, z, yaw);
    if (this.n >= this.max || eyeView.on && this._hidden(x, y, z)) { this.r.fill(0); this.s.fill(1); return; }
    const W = this.world, R = this.r, B = this.B, D = this.data, row = this.n++ * this.width * 4;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(-pitch), sp = Math.sin(-pitch), cz = Math.cos(-roll), sz = Math.sin(-roll);
    const m = [ // Ry * Rx * Rz * size
      (cy * cz + sy * sp * sz) * size, (-cy * sz + sy * sp * cz) * size, sy * cp * size, x,
      cp * sz * size, cp * cz * size, -sp * size, y,
      (-sy * cz + cy * sp * sz) * size, (sy * sz + cy * sp * cz) * size, cy * cp * size, z];
    for (let b = 0; b < B; b++) {
      const par = this.bones[b].parent, o = this.off[b], w = b * 12, root = par === undefined || par < 0, q = root ? m : W, k0 = root ? 0 : par * 12;
      const a = R[b * 3], c = R[b * 3 + 1], e = R[b * 3 + 2], ca = Math.cos(a), sa = Math.sin(a), cc = Math.cos(c), sc = Math.sin(c), ce = Math.cos(e), se = Math.sin(e), S = this.s[b];
      const l0 = ce * cc * S, l1 = (ce * sc * sa - se * ca) * S, l2 = (ce * sc * ca + se * sa) * S, l3 = se * cc * S, l4 = (se * sc * sa + ce * ca) * S, l5 = (se * sc * ca - ce * sa) * S, l6 = -sc * S, l7 = cc * sa * S, l8 = cc * ca * S;
      const rp = this.bones[b].p, out = row + b * 12;
      for (let i = 0; i < 12; i += 4) {
        const q0 = q[k0 + i], q1 = q[k0 + i + 1], q2 = q[k0 + i + 2], q3 = q[k0 + i + 3];
        const A = q0 * l0 + q1 * l3 + q2 * l6, Q = q0 * l1 + q1 * l4 + q2 * l7, C = q0 * l2 + q1 * l5 + q2 * l8, T = q0 * o[0] + q1 * o[1] + q2 * o[2] + q3;
        W[w + i] = A; W[w + i + 1] = Q; W[w + i + 2] = C; W[w + i + 3] = T;
        D[out + i] = A; D[out + i + 1] = Q; D[out + i + 2] = C; D[out + i + 3] = T - A * rp[0] - Q * rp[1] - C * rp[2];
      }
    }
    const tt = row + B * 12; D[tt] = tr; D[tt + 1] = tg; D[tt + 2] = tb; D[tt + 3] = gloss;
    R.fill(0); this.s.fill(1);
  }
  _hidden(x, y, z) {
    const dx = x - eyeView.x, dz = z - eyeView.z, d = Math.sqrt(dx * dx + dz * dz); if (d > this.reach) return true;
    return d > 9 && Math.abs(y - eyeView.y) < d && dx * eyeView.fx + dz * eyeView.fz < d * eyeView.cos;
  }
  end() { this.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.tex.needsUpdate = true; }
}
