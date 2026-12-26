// The sea surface: five simulated waves for shape, a tiling patch of small waves for detail, a mirror picture for reflections,
// and a foam map (seen from above, redrawn every frame) for wakes and blasts.
import * as THREE from "three";
import { SEABED, SHORE } from "./sim.js";
import { NOISE, SKY } from "./glsl.js";
const C = (h) => new THREE.Color(h), half = THREE.DataUtils.toHalfFloat;
export const FOAM_HALF = 150; const FOAM_MAX = 2600;

let tile = null; // slopes in r,g; height in b; lacy foam pattern in a
function waveTile() {
  if (tile) return tile; const N = 256, D = new Float32Array(N * N * 4), T = Math.PI * 2 / N; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let w = 0; w < 64; w++) { const m = 2 + Math.pow(rnd(), 1.6) * 34, a = (rnd() + rnd() + rnd() - 1.5) * 1.7, kx = Math.round(Math.cos(a) * m), kz = Math.round(Math.sin(a) * m), k = Math.hypot(kx, kz) || 1, amp = 1 / Math.pow(k, 1.12), ph = rnd() * 6.283;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (kx * x + kz * y) * T + ph, c = Math.cos(q) * amp, i = (y * N + x) * 4; D[i] += kx * c; D[i + 1] += kz * c; D[i + 2] += Math.sin(q) * amp; } }
  const grid = (n) => { const g = new Float32Array(n * n).map(() => rnd()); return (x, y) => { const X = x / N * n, Y = y / N * n, i = Math.floor(X), j = Math.floor(Y); let f = X - i, h = Y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const at = (a, b) => g[(b % n) * n + a % n]; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h; }; };
  const G = [8, 16, 32, 64, 128].map(grid); let v0 = 0, v1 = 0; for (let i = 0; i < N * N; i++) { v0 += D[i * 4] ** 2 + D[i * 4 + 1] ** 2; v1 += D[i * 4 + 2] ** 2; } v0 = 1 / Math.sqrt(v0 / N / N / 2); v1 = 1 / Math.sqrt(v1 / N / N);
  const H = new Uint16Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; let r = 0, a = 0.5; for (const g of G) { r += a * (1 - Math.abs(2 * g(x, y) - 1)); a *= 0.62; } H[i] = half(D[i] * v0); H[i + 1] = half(D[i + 1] * v0); H[i + 2] = half(D[i + 2] * v1); H[i + 3] = half(Math.min(1, Math.max(0, (r / 1.19 - 0.3) * 1.9))); }
  tile = new THREE.DataTexture(H, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.magFilter = THREE.LinearFilter; tile.generateMipmaps = true; tile.anisotropy = 8; tile.needsUpdate = true; return tile;
}

export class Water {
  constructor(view) {
    this.v = view; const night = view.night, W = view.w.waves, R = 170, S = 220, pos = [0, 0, 0], idx = [];
    for (let i = 1; i <= R; i++) { const r = 0.7 * i + 2 * (Math.exp(i / 19.5) - 1); for (let j = 0; j < S; j++) { const a = j / S * 6.28319; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j); for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const v = (value) => ({ value }); this.foamRT = view.foamRT; this.mirror = view.mirrorRT;
    this.u = { ...view.skyU, t: v(0), A: v(W.map((w) => new THREE.Vector4(w.a, w.k, w.w, w.ph))), D: v(W.map((w) => new THREE.Vector2(w.dx, w.dz))), deep: v(C(night ? 0x061a1b : 0x0b3a3c)), crest: v(C(night ? 0x12383a : 0x2f8079)), far: v(view.air.far), sea: v(view.w.sea), mur: v(new THREE.Vector4(...C(night ? 0x04201f : 0x17504c).toArray(), night ? 55 : 75)),
      tile: v(waveTile()), mir: v(this.mirror.texture), mvp: v(new THREE.Matrix4()), mk: v(0), fm: v(this.foamRT.texture), fc: v(new THREE.Vector2()), fk: v(1), wind: v(new THREE.Vector2(Math.sin(view.w.windDir), Math.cos(view.w.windDir))), shade: v(view.deckTex), amb: v(C(night ? 0x2a3a4c : 0xb9c9d2)) };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, transparent: true, vertexShader: `uniform float t;uniform vec4 A[5];uniform vec2 D[5];varying vec3 p;varying float hh;
      void main(){vec4 w=modelMatrix*vec4(position,1.);float r=length(position.xz),h=0.;for(int i=0;i<5;i++)h+=A[i].x*sin(A[i].y*dot(D[i],w.xz)-A[i].z*t+A[i].w)*smoothstep(28./A[i].y,9./A[i].y,r);w.y=h;hh=h;p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float t,far,sea,mk,fk,night;uniform vec4 A[5],mur;uniform vec2 D[5],fc,wind;uniform vec3 sun,hz,top,sc,warm,deep,crest,amb;uniform sampler2D tile,mir,fm,shade;uniform mat4 mvp;varying vec3 p;varying float hh;
      ${NOISE}${SKY}
      vec4 T(float size,vec2 off,float a){float c=cos(a),s=sin(a);vec2 q=mat2(c,-s,s,c)*(p.xz-off*t)/size;vec4 k=texture2D(tile,q);k.xy=mat2(c,s,-s,c)*k.xy;return k;}
      float deck(float zc,float w,float row){float k=(35.-p.y)/sun.y;vec2 q=p.xz+sun.xz*k;float up=texture2D(shade,vec2(q.x/2120.+.5,row)).r;return up*(1.-smoothstep(w-1.2,w+1.2,abs(q.y-zc)));}
      void main(){vec3 v=cameraPosition-p;float d=length(v);v/=d;
      vec2 g=vec2(0.);for(int i=0;i<5;i++)g+=D[i]*A[i].x*A[i].y*cos(A[i].y*dot(D[i],p.xz)-A[i].z*t+A[i].w)*exp(-d*A[i].y*.0016);
      float base=atan(wind.y,wind.x),am=.62+.3*sea,gust=.55+.9*vn(p.xz*.004+t*.01);vec4 a=T(83.,wind*2.1,base),b=T(19.3,wind*1.25,base+.55),c3=T(4.7,wind*.7,base-.5);
      vec2 s1=a.xy*.052+b.xy*.062*gust+c3.xy*.07*gust;g+=s1*am;
      float fr=0.;vec2 fq=(p.xz-fc)*fk+.5;if(fq.x>0.&&fq.x<1.&&fq.y>0.&&fq.y<1.){float e=1./512.;fr=texture2D(fm,fq).r;g+=vec2(texture2D(fm,fq+vec2(e,0.)).g-texture2D(fm,fq-vec2(e,0.)).g,texture2D(fm,fq+vec2(0.,e)).g-texture2D(fm,fq-vec2(0.,e)).g)*-.55;}
      vec3 n=normalize(vec3(-g.x,1.,-g.y));
      if(cameraPosition.y<p.y){float q=smoothstep(3.,mur.w,d),win=smoothstep(.52,.78,dot(v,-n)+(a.b+b.b)*.03);vec3 lit=mix(mur.rgb*1.3,mix(hz,top,.35)*(night>.5?2.2:1.25),win)*(.8+.45*n.x+.25*a.b)+sc*pow(max(dot(normalize(vec3(-v.x,abs(v.y)*1.33,-v.z)),sun),0.),40.)*.8;lit=mix(lit,mur.rgb*.5,clamp(fr*1.4,0.,.8));gl_FragColor=vec4(mix(lit,mur.rgb,q),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;}
      float sh=mk>-1.?max(deck(0.,6.5,.25),deck(-54.,13.5,.75)):0.;sh*=1.-.0*night;
      float rough=clamp(d*.0011,0.,.75)*(.6+.3*sea),nv=max(dot(n,v),.0);float F=.02+.98*pow(1.-clamp(nv+rough*.09,0.,1.),5.);
      vec3 r=reflect(-v,n);r.y=abs(r.y)+rough*.05;r=normalize(r);vec3 R=skyBase(r);
      if(mk>0.){vec4 q=mvp*vec4(p.x,0.,p.z,1.);vec2 uv=q.xy/q.w*.5+.5,fw=normalize(v.xz+1e-5);float al=dot(g,fw),sd=dot(g,vec2(-fw.y,fw.x)),k=min(1.,60./d+.12);uv+=vec2(sd*.10,al*.34)*k;uv=clamp(uv,.004,.996);float lod=1.+rough*4.;vec3 m=textureLod(mir,uv,lod).rgb*.5+textureLod(mir,clamp(uv+vec2(0.,-.02*k),.004,.996),lod).rgb*.25+textureLod(mir,clamp(uv+vec2(0.,.02*k),.004,.996),lod).rgb*.25;R=mix(R,m,mk);}
      float thin=clamp(hh*.55+a.b*.12+b.b*.06+.25,0.,1.)*(.35+.65*pow(max(dot(-v,sun)*.5+.5,0.),2.));
      vec3 body=mix(deep,crest,thin*.75)*(1.-.45*sh);body=mix(body,deep*1.25,rough*.4);
      vec3 c=mix(body,R,F);
      vec3 H=normalize(v+sun);vec2 want=-H.xz/max(H.y,.05),dl=want-g;float s2=.0022+.0010*sea+rough*.035;float sp=exp(-dot(dl,dl)/(2.*s2))/(6.283*s2)*(.02+.98*pow(1.-max(dot(H,v),0.),5.))/(4.*max(nv,.12)*max(H.y,.2));c+=sc*min(sp,14.)*(1.-.92*sh)*(night>.5?.2:.85);
      float lace=mix(texture2D(tile,p.xz/9.+wind*t*.03).a,texture2D(tile,p.zx/2.3).a,.5),cap=smoothstep(.72,1.4,hh*.75+a.b*.34+b.b*.2+c3.b*.1+(sea-1.)*.18)*(.25+.75*vn(p.xz*.05))*.8*step(.5,sea),cover=clamp(cap+fr,0.,1.);
      float fo=smoothstep(1.02-cover,1.4-cover*.95,lace+.12)*exp(-d*.0009);fo=max(fo,clamp(fr-.9,0.,.6));vec3 foam=(amb+sc*max(sun.y+dot(n.xz,sun.xz),0.)*.55*(1.-.8*sh))*.72;c=mix(c,foam,clamp(fo,0.,.93));c+=crest*.35*clamp(fr,0.,1.)*(1.-fo)*(amb+.2);
      vec3 air=mix(hz,warm,pow(max(dot(-v,sun),0.),3.)*.5*(1.-night));c=mix(c,air,smoothstep(150.,far,d));gl_FragColor=vec4(c,mix(.9,1.,clamp(F*3.+d*.02,0.,1.)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; view.scene.add(this.mesh);
    // seabed with moving light on it
    const bm = new THREE.MeshStandardMaterial({ color: night ? 0x2c3a30 : 0x6a745a, roughness: 1 }); this.bu = { t: v(0), day: v(night ? 0.25 : 1) };
    bm.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.bu); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 wp;").replace("#include <project_vertex>", "#include <project_vertex>\nwp=(modelMatrix*vec4(transformed,1.)).xyz;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 wp;uniform float t,day;${NOISE}`).replace("#include <color_fragment>", `diffuseColor.rgb*=.62+.55*fbm(wp.xz*.12)+.25*sin(dot(wp.xz,vec2(1.9,3.1))+4.*vn(wp.xz*.25))*.5;vec2 q=wp.xz*.32;float ca=1.-abs(2.*vn(q+t*.35+vn(q*1.7-t*.3))-1.),cb=1.-abs(2.*vn(q*1.6-t*.4+vn(q))-1.);diffuseColor.rgb*=1.+day*2.2*pow(ca*cb,5.);`); };
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(2 * SHORE + 200, 5000), bm); bed.rotation.x = -Math.PI / 2; bed.position.y = SEABED; view.scene.add(bed); this.bed = bed;
    this.initFoam();
  }
  // ---------- foam map ----------
  initFoam() {
    this.spots = []; const g = this.fg = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(FOAM_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("k", new THREE.BufferAttribute(new Float32Array(FOAM_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: "attribute vec3 k;varying vec3 c;void main(){c=k;gl_Position=vec4(position.xy,0.,1.);gl_PointSize=k.x;}", fragmentShader: "varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=1.-r*r;gl_FragColor=vec4(c.y*a*a,c.z*a*a,0.,1.);}" });
    this.fs = new THREE.Scene(); const p = new THREE.Points(g, m); p.frustumCulled = false; this.fs.add(p); this.fcam = new THREE.Camera();
  }
  spot(x, z, o) { if (this.spots.length >= FOAM_MAX - 260) this.spots.shift(); this.spots.push({ x, z, vx: 0, vz: 0, t: 0, L: 6, s0: 2, s1: 6, a: 0.8, h: 0, ...o }); }
  drawFoam(dt, fx, fz) {
    const px = 2 * FOAM_HALF / this.foamRT.width; fx = Math.round(fx / px) * px; fz = Math.round(fz / px) * px; const P = this.fg.attributes.position.array, K = this.fg.attributes.k.array, k = this.foamRT.width / (2 * FOAM_HALF); let n = 0, j = 0;
    const put = (x, z, s, a, h) => { const X = (x - fx) / FOAM_HALF, Z = (z - fz) / FOAM_HALF; if (n >= FOAM_MAX || Math.abs(X) > 1.05 || Math.abs(Z) > 1.05) return; P[n * 3] = X; P[n * 3 + 1] = Z; K[n * 3] = Math.max(1.5, s * k); K[n * 3 + 1] = a; K[n * 3 + 2] = h; n++; };
    for (const s of this.spots) { s.t += dt; if (s.t >= s.L) continue; this.spots[j++] = s; const u = s.t / s.L, f = Math.exp(-dt * 0.35); s.vx *= f; s.vz *= f; s.x += s.vx * dt; s.z += s.vz * dt; put(s.x, s.z, s.s0 + (s.s1 - s.s0) * Math.sqrt(u), s.a * (1 - u) * Math.min(1, s.t * 6 + 0.3), s.h * (1 - u)); }
    this.spots.length = j;
    for (const q of this.v.w.bridge.parts) if (q.box && Math.abs(q.x - fx) < FOAM_HALF + 10 && Math.abs(q.z - fz) < FOAM_HALF + 10) { const T = this.v.time, w = q.box[2] + 2; for (let i = -1; i <= 1; i++) put(q.x + Math.sin(T * 0.7 + i) * 0.6, q.z + i * w * 0.8, 9 + Math.sin(T + i * 2 + q.x) * 1.2, 0.4, 0); }
    this.fg.attributes.position.needsUpdate = this.fg.attributes.k.needsUpdate = true; this.fg.setDrawRange(0, n); this.u.fc.value.set(fx, fz); this.u.fk.value = 1 / (2 * FOAM_HALF);
    const r = this.v.r; r.setRenderTarget(this.foamRT); r.setClearColor(0, 1); r.clear(); r.render(this.fs, this.fcam);
  }
  // ---------- mirror picture: the scene from below the surface, cut at the waterline ----------
  drawMirror(cam) {
    const M = this.mcam ??= new THREE.PerspectiveCamera(), r = this.v.r, p = cam.position, f = new THREE.Vector3(), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); cam.getWorldDirection(f);
    M.position.set(p.x, -p.y, p.z); M.up.set(u.x, -u.y, u.z).negate(); f.y = -f.y; M.lookAt(f.add(M.position)); M.near = cam.near; M.far = cam.far; M.updateMatrixWorld(); M.projectionMatrix.copy(cam.projectionMatrix); M.matrixWorldInverse.copy(M.matrixWorld).invert();
    this.u.mvp.value.multiplyMatrices(M.projectionMatrix, M.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.05).applyMatrix4(M.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = M.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; M.projectionMatrixInverse.copy(M.projectionMatrix).invert();
    this.mesh.visible = this.bed.visible = false; r.setRenderTarget(this.mirror); r.clear(); r.render(this.v.scene, M); this.mesh.visible = this.bed.visible = true;
  }
}
