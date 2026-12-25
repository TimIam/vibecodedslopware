// Ember Atoll: fire and vapour. Flowing lava, glowing seams in the rock, smoke, steam and sparks.
import * as THREE from 'three';
import { rng, lerp, smooth } from '../../core/util.js';
import { flows, CONE, groundHeight } from './ember_terrain.js';

const NOISE = /* glsl */`
float eH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 eH2(vec2 p){ return vec2(eH(p),eH(p+19.19)); }
float eN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(eH(i),eH(i+vec2(1,0)),f.x),mix(eH(i+vec2(0,1)),eH(i+vec2(1,1)),f.x),f.y); }
float eF(vec2 p){ return eN(p)*.5+eN(p*2.1+3.7)*.27+eN(p*4.3+9.1)*.15+eN(p*8.9+1.3)*.08; }
// distance to the nearest plate edge (cell crack), and the cell id
vec2 eV(vec2 p){ vec2 n=floor(p),f=fract(p); float a=8.,b=8.,id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 r=g+eH2(n+g)*.86-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=eH(n+g+7.7);} else if(d<b){ b=d; } }
  return vec2(sqrt(b)-sqrt(a),id); }
vec3 eHeat(float t){ t=clamp(t,0.,1.); return mix(mix(vec3(.32,.012,0.),vec3(1.5,.13,.008),smoothstep(.05,.45,t)),mix(vec3(3.6,.75,.06),vec3(6.5,2.9,.62),smoothstep(.72,1.,t)),smoothstep(.4,.8,t)); }
`;

export function createLava(ctx) {
  const time = { value: 0 }, group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = s => {
    s.uniforms.eT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lava; varying vec3 vLava; varying vec2 vLuv; varying float vWy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLava=lava; vLuv=uv; vWy=(modelMatrix*vec4(position,1.)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float eT; varying vec3 vLava; varying vec2 vLuv; varying float vWy;\n${NOISE}
      vec4 lavaAt(vec2 uv, float edge, float heat){
        float mid=1.-edge*edge; vec2 q=vec2(uv.x, uv.y-eT*.32); // the crust rides the stream
        q+=vec2(eF(q*.7),eF(q*.7+31.))*.9-.45;
        float big=eF(q*.33+11.); vec2 a=eV(q*mix(vec2(.8,.42),vec2(1.7,1.),smoothstep(.35,.65,big))); vec2 b=eV(q*vec2(3.3,2.)+4.); float open=smoothstep(.3,.62,eF(q*.55+3.));
        float crack=(1.-smoothstep(.0,.05+open*(.09+heat*.1),a.x))*(.35+.65*open); float fine=(1.-smoothstep(0.,.1,b.x))*.34;
        float river=smoothstep(.42,.8,eF(vec2(uv.x*.9,uv.y*.35-eT*.2)))*mid;
        float t=max(crack,fine*smoothstep(.2,.7,river+heat*.35)); t=max(t,river*heat*1.05);
        t*=mix(.3,1.,smoothstep(0.,.45,mid))*(.35+heat*.8)*(.86+.14*sin(eT*1.7+uv.y*.7+a.y*6.));
        return vec4(t,a.x,b.x,a.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 lv=lavaAt(vLuv,vLava.x,vLava.y); float crustN=eF(vLuv*vec2(6.,5.)-vec2(0.,eT*1.6));
        diffuseColor.rgb=mix(vec3(.018,.016,.017),vec3(.075,.066,.062),crustN*crustN+lv.w*.25);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.42,.95,crustN);')
      .replace('#include <normal_fragment_maps>', `{ float h0=crustN*.06+smoothstep(0.,.35,lv.y)*.1; vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition); vec2 dh=vec2(dFdx(h0),dFdy(h0)); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(abs(det)*normal+gr); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=smoothstep(-.3,.12,vWy)*eHeat(lv.x)*smoothstep(.03,.16,lv.x)*1.25;');
  };
  mat.customProgramCacheKey = () => 'ember-lava';
  for (const f of flows) {
    const K = 9, pos = [], uv = [], lv = [], idx = [], S = f.samples;
    S.forEach((p, i) => {
      for (let k = 0; k < K; k++) {
        const e = k / (K - 1) * 2 - 1, w = p.w * 1.12;
        pos.push(p.x - p.tz * e * w, p.y + 0.12 - e * e * 0.34 - (p.t > 0.93 ? (p.t - 0.93) * 6 : 0), p.z + p.tx * e * w);
        uv.push(e * w, p.s); lv.push(Math.abs(e), p.heat, p.t);
      }
      if (i) for (let k = 0; k < K - 1; k++) { const a = (i - 1) * K + k, b = a + 1, c = a + K, d = c + 1; idx.push(a, b, c, b, d, c); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lava', new THREE.Float32BufferAttribute(lv, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(4) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m);
  }
  // the lake in the crater
  const lakeY = flows[0].samples[0].y + 0.1, lg = new THREE.CircleGeometry(5.4, 48, 0, Math.PI * 2).rotateX(-Math.PI / 2), n = lg.attributes.position.count, la = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = Math.hypot(lg.attributes.position.getX(i), lg.attributes.position.getZ(i)) / 5.4; la.set([r * 0.7, 1.15, 0], i * 3); lg.attributes.uv.setXY(i, lg.attributes.position.getX(i), lg.attributes.position.getZ(i)); }
  lg.setAttribute('lava', new THREE.BufferAttribute(la, 3));
  const lake = new THREE.Mesh(lg, mat); lake.position.set(CONE.x, lakeY, CONE.z); group.add(lake); CONE.lake = lakeY;
  return { group, time };
}

export function createSeams(geometry, time) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { eT: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float seam; varying vec2 vP; varying float vS; varying vec3 vW; varying float vD; void main(){ vS=seam; vP=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vD=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: `uniform float eT; varying vec2 vP; varying float vS; varying vec3 vW; varying float vD;\n${NOISE}
      void main(){ vec2 p=vP; p+=vec2(eF(p*.8),eF(p*.8+17.))*1.3-.65;
        float a=eV(p*1.05).x, b=eV(p*2.6+3.).x; float br=eF(vW.xz*.35+eT*.03);
        float c=(1.-smoothstep(.01,.07,a))+(1.-smoothstep(0.,.07,b))*.5*smoothstep(.45,.9,vS);
        float t=c*smoothstep(.05,.75,vS)*smoothstep(.42,.72,br+vS*.2)*smoothstep(0.,.5,vW.y)*(.8+.2*sin(eT*.9+vW.x*.8+vW.z*.5));
        float halo=(1.-smoothstep(0.,.5,a))*vS*vS*.07*smoothstep(0.,.5,vW.y);
        vec3 col=eHeat(t*.86)*smoothstep(.04,.2,t)+vec3(1.,.13,.015)*halo;
        gl_FragColor=vec4(col*exp(-vD*.0035),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geometry, mat); m.renderOrder = 1; m.name = 'ember-seams';
  return m;
}

function puffTexture() {
  // four different billows in one sheet: rgb = fake normal, a = density
  const S = 512, H = S / 2, data = new Uint8Array(S * S * 4), r = rng(77);
  for (let q = 0; q < 4; q++) {
    const blobs = []; for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 0.56, s = lerp(0.3, 0.1, d / 0.56) * (0.6 + r() * 0.8); blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.92, (r() - 0.5) * 0.5, s]); }
    const ox = (q & 1) * H, oy = (q >> 1) * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
      const u = x / H * 2 - 1, v = y / H * 2 - 1; let nx = 0, ny = 0, z = -9, dens = 0;
      for (const b of blobs) { const dx = u - b[0], dy = v - b[1], k = 1 - (dx * dx + dy * dy) / (b[3] * b[3]); if (k > 0) { const h = b[2] + Math.sqrt(k) * b[3]; dens += k * k * 0.75; const w = Math.max(0, h - z + 0.05); if (h > z) z = h; const m = Math.min(1, w * 6); nx = lerp(nx, dx / b[3], m); ny = lerp(ny, dy / b[3], m); } }
      const edge = smooth(1, 0.62, Math.hypot(u, v)), a = (1 - Math.exp(-dens * 0.85)) * edge, i = ((oy + y) * S + ox + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255; data[i + 1] = (-ny * 0.5 + 0.5) * 255; data[i + 2] = (z * 0.5 + 0.5) * 255; data[i + 3] = a * 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// plumes: [{x,y,z,n,rise,life,s0,s1,wind:[x,z],color,alpha,glow}]
export function createSmoke(ctx, plumes, time) {
  const total = plumes.reduce((s, p) => s + p.n, 0), r = rng(9), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  const A = new Float32Array(total * 4), B = new Float32Array(total * 4), C = new Float32Array(total * 4), D = new Float32Array(total * 4), order = [];
  for (const p of plumes) for (let i = 0; i < p.n; i++) order.push([p, (i + r() * 0.6) / p.n]);
  order.forEach(([p, ph], i) => { A.set([p.x + (r() - 0.5) * (p.spread || 0), p.y, p.z + (r() - 0.5) * (p.spread || 0), ph], i * 4); B.set([p.rise * (0.85 + r() * 0.3), p.life, p.s0, p.s1], i * 4); C.set([p.wind[0], p.wind[1], p.alpha, p.glow || 0], i * 4); D.set([...p.color, r()], i * 4); });
  g.setAttribute('pA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('pB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('pC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('pD', new THREE.InstancedBufferAttribute(D, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { eT: time, map: { value: puffTexture() }, sunDir: { value: ctx.sky?.sunDir || new THREE.Vector3(0, 0.3, 1) }, sunCol: { value: new THREE.Color(1.7, 0.72, 0.36) }, amb: { value: new THREE.Color(0.2, 0.17, 0.2) }, hazeCol: { value: new THREE.Color(0.5, 0.25, 0.16) } },
    transparent: true, depthWrite: false,
    vertexShader: `uniform float eT; uniform vec3 sunDir; attribute vec4 pA,pB,pC,pD; varying vec2 vU; varying float vA,vG,vD; varying vec3 vC,vS; varying vec2 vR;
      void main(){ float age=fract(eT/pB.y+pA.w), k=pD.w; float up=pow(age,.78);
        vec3 c=pA.xyz+vec3(pC.x*age*(.35+age),pB.x*up,pC.y*age*(.35+age)); float sw=age*pB.w*.35; c.x+=sin(k*40.+age*5.)*sw; c.z+=cos(k*57.+age*4.)*sw;
        float size=mix(pB.z,pB.w,pow(age,.72)); float an=k*6.28+(k-.5)*eT*.16; vR=vec2(cos(an),sin(an));
        vec4 v=viewMatrix*vec4(c,1.); vec2 p=position.xy; p=vec2(p.x*vR.x-p.y*vR.y,p.x*vR.y+p.y*vR.x); v.xy+=p*size;
        // do not smother the camera
        float close=smoothstep(size*.25,size*.9+1.2,-v.z);
        vA=smoothstep(0.,.07,age)*pow(1.-age,1.25)*pC.z*close; vG=pC.w*pow(1.-age,7.)*.9; vC=pD.rgb; vD=-v.z; vU=(uv+vec2(step(.5,k),step(.5,fract(k*7.))))*.5;
        vS=(viewMatrix*vec4(sunDir,0.)).xyz; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sunCol,amb,hazeCol; varying vec2 vU,vR; varying float vA,vG,vD; varying vec3 vC,vS;
      void main(){ vec4 m=texture2D(map,vU); if(m.a<.01) discard; vec2 n=m.rg*2.-1.; n=vec2(n.x*vR.x-n.y*vR.y,n.x*vR.y+n.y*vR.x);
        vec3 N=normalize(vec3(n,1.05)); float l=dot(N,vS)*.5+.5; float back=pow(max(-vS.z,0.),3.)*(1.-m.a)*1.7;
        vec3 col=vC*(amb*(.65+.5*N.y+.35*m.b)+sunCol*(l*l*.85+back)); col+=vec3(3.2,.55,.07)*vG*(.55-.45*N.y)*(1.2-m.b);
        col=mix(col,hazeCol,1.-exp(-vD*.0016)); gl_FragColor=vec4(col,m.a*vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'ember-smoke';
  return mesh;
}

// spatter thrown out of the crater and the sea entry
export function createSparks(sources, time) {
  const r = rng(4), pos = [], vel = [], seed = [];
  for (const s of sources) for (let i = 0; i < s.n; i++) { const a = r() * 6.283, sp = r() * s.spread; pos.push(s.x, s.y, s.z); vel.push(Math.cos(a) * sp, s.up * (0.55 + r() * 0.6), Math.sin(a) * sp); seed.push(r(), s.size); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('vel', new THREE.Float32BufferAttribute(vel, 3)); g.setAttribute('sd', new THREE.Float32BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({ uniforms: { eT: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float eT; attribute vec3 vel; attribute vec2 sd; varying float vL; void main(){ float k=fract(eT*(.32+sd.x*.2)+sd.x*13.), t=k*2.6; vec3 p=position+vel*t; p.y-=2.6*t*t; vL=(1.-k)*(.4+.6*step(.35,fract(floor(eT*.3+sd.x*13.)*sd.x*7.))); vec4 v=viewMatrix*vec4(p,1.); gl_PointSize=clamp(sd.y*420./-v.z,1.,14.); gl_Position=projectionMatrix*v; }',
    fragmentShader: 'varying float vL; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,d); gl_FragColor=vec4(mix(vec3(1.6,.16,.01),vec3(6.,2.4,.5),vL)*a*vL,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = 7; return p;
}
export { groundHeight };
