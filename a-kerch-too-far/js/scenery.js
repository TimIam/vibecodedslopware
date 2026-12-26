// Sky, clouds and the invented shores.
import * as THREE from "three";
import { SHORE } from "./sim.js";
import { NOISE, SKY } from "./glsl.js";
const C = (h) => new THREE.Color(h), clamp01 = (v) => Math.max(0, Math.min(1, v)), sm = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };

export function sky(view) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...view.skyU, t: view.clock, plain: { value: 0 } },
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}",
    fragmentShader: `varying vec3 d;uniform vec3 sun,hz,top,sc,warm;uniform float night,t,plain;${NOISE}${SKY}
      float cl(vec2 q){return fbm(q+fbm(q*.6)*.7);}
      void main(){vec3 v=normalize(d);float s=max(dot(v,sun),0.);vec3 c=skyBase(v);
      if(night>.5){vec3 a=abs(v);vec2 q=a.y>max(a.x,a.z)?v.xz/a.y:a.x>a.z?v.yz/a.x+9.:v.xy/a.z+19.;q*=190.;vec2 i=floor(q),f=fract(q)-.5;float k=h21(i);vec2 o=vec2(h21(i+3.1),h21(i+7.7))-.5;c+=step(.975,k)*smoothstep(.16,.0,length(f-o*.6))*pow(h21(i+1.7),3.)*vec3(.8,.9,1.1)*1.1*smoothstep(.03,.35,v.y);}
      float disc=night>.5?smoothstep(.99985,.99991,s)*(3.2+1.5*fbm(v.xy*160.)):smoothstep(.99988,.99997,s)*60.;
      if(v.y>.0){vec2 q=v.xz/(v.y+.11)*1.25+vec2(t*.0025,t*.001);float n=cl(q),lit=cl(q+sun.xz*.16),cov=smoothstep(.47,.80,n),hi=smoothstep(.45,.95,fbm(q*vec2(.5,2.1)+20.))*.35;
        float sh=clamp(.62+(n-lit)*3.2,0.,1.);vec3 day=mix(hz*.62+top*.10,vec3(1.02,.98,.93)+sc*.12,sh),nt=mix(hz*.55,hz*1.5+sc*.05,sh);vec3 k=mix(day,nt,night);k+=sc*pow(s,24.)*(1.-cov*.7)*mix(1.1,.35,night);k=mix(k,warm,(1.-night)*pow(s,3.)*exp(-v.y*5.)*.6);
        float fade=smoothstep(.015,.2,v.y);c=mix(c,mix(hz,vec3(1.),.5-.4*night),hi*fade*(1.-plain));cov*=fade*.92*(1.-plain*.6);c=mix(c,k,cov);disc*=1.-cov;}
      if(plain<.5)c+=sc*disc;gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const b = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), m); b.frustumCulled = false; b.renderOrder = -10; return b;
}
export function environment(view) { // soft light and reflections for painted metal, taken from the sky itself
  const g = new THREE.PMREMGenerator(view.r), s = new THREE.Scene(), k = view.skyMesh, floor = new THREE.Mesh(new THREE.CircleGeometry(800, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: view.night ? 0x0a1416 : 0x33545a })); floor.position.y = -40; s.add(floor);
  k.material.uniforms.plain.value = 1; s.add(k); const rt = g.fromScene(s, 0, 1, 2000); k.material.uniforms.plain.value = 0; view.scene.add(k); g.dispose(); floor.geometry.dispose(); floor.material.dispose(); return rt;
}

// ---------- land ----------
const N2 = (x, z) => { const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(z), f = sm(0, 1, x - i), g = sm(0, 1, z - j); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
export function ground(e, x, z) { // height at x metres inland on side e
  const n = Math.sin(z * 0.0031 + e) * 0.5 + Math.sin(z * 0.011 + x * 0.004) * 0.28 + Math.sin(x * 0.017 - z * 0.007) * 0.2, wig = (N2(z * 0.013 + e * 9, 3.3) - 0.5) * 34 * sm(120, 420, Math.abs(z)), edge = x + n * (45 + Math.min(520, Math.max(0, Math.abs(z) - 700) * 0.16)) - 14 + wig;
  let h = edge < 0 ? Math.max(-14, edge * 0.16) : Math.min(16, 0.4 + edge * 0.05 + sm(14, 60, edge) * 9) + Math.max(0, n + 0.4) * Math.min(60, x * 0.03) + (N2(x * 0.012, z * 0.012) - 0.5) * Math.min(10, edge * 0.06);
  const road = (1 - sm(10, 19, z)) * sm(-90, -76, z); if (road > 0 && x > -14) { const y = 10.3 + sm(30, 170, x) * 6 + sm(300, 1500, x) * 14; h += (y - h) * road; } return h;
}
export function land(view) {
  const NX = 110, NZ = 300, night = view.night, U = { ...view.skyU, far: { value: view.air.far } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 }); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 wp;").replace("#include <project_vertex>", "#include <project_vertex>\nwp=transformed;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 wp;${NOISE}`).replace("#include <color_fragment>", `
      float X=abs(wp.x)-${SHORE}.,big=fbm(wp.xz*.0045),mid=fbm(wp.xz*.03),fine=vn(wp.xz*.9)*.5+vn(wp.xz*3.1)*.5,dist=length(cameraPosition-wp);fine=mix(fine,.5,smoothstep(80.,500.,dist));
      vec3 dry=mix(vec3(.33,.29,.17),vec3(.17,.20,.09),smoothstep(.3,.7,big*.6+mid*.5));dry*=.7+.6*fine;
      vec2 q=mat2(.94,.34,-.34,.94)*wp.xz/vec2(330.,210.);q.x+=floor(q.y)*.37;q+=(vec2(vn(wp.xz*.0011),vn(wp.zx*.0011+9.))-.5)*2.2;vec2 id=floor(q),f=fract(q);float wd=330.,ht=210.;if(h21(id+2.)>.45){id.x=id.x*2.+step(.5,f.x)+77.;f.x=fract(f.x*2.);wd=165.;}if(h21(id+8.)>.6){id.y=id.y*2.+step(.5,f.y)+31.;f.y=fract(f.y*2.);ht=105.;}float k=h21(id),farm=smoothstep(170.,320.,X)*step(.3,vn(wp.xz*.0016+4.))*step(120.,abs(wp.z+27.));
      vec3 crop=k<.3?vec3(.36,.30,.14):k<.55?vec3(.20,.24,.09):k<.8?vec3(.21,.15,.09):vec3(.29,.29,.15);crop*=.82+.3*mid+.10*sin(q.y*210.)*(1.-smoothstep(500.,1600.,dist));float hedge=min(min(f.x,1.-f.x)*wd,min(f.y,1.-f.y)*ht);vec3 c=mix(dry,mix(vec3(.10,.13,.05),crop,smoothstep(3.,8.,hedge)),farm);
      vec3 sand=vec3(.46,.40,.28)*(.75+.4*fine),wet=vec3(.17,.15,.10);c=mix(c,sand,1.-smoothstep(2.2,4.6,wp.y+mid*2.));c=mix(c,wet,1.-smoothstep(.2,1.2,wp.y));
      float slope=normalize(cross(dFdx(wp),dFdy(wp))).y;c=mix(c,vec3(.36,.31,.21)*(.6+.7*mid),(1.-smoothstep(.72,.92,abs(slope)))*step(1.,wp.y));
      if(X>-6.){float r=abs(wp.z+54.),l=abs(wp.z);c=mix(vec3(.075),c,smoothstep(12.6,13.6,r));c=mix(vec3(.6),c,min(1.,step(.18,abs(r-6.6))+step(.5,fract(wp.x/12.)))*1.);c=mix(vec3(.42),c,step(.22,abs(r-12.)));c=mix(vec3(.23,.21,.19)*(.7+.6*fine),c,smoothstep(5.,6.2,l));}
      diffuseColor.rgb=c;`); };
  const obj = [], lights = [];
  for (const e of [-1, 1]) {
    const pos = [], ix = []; for (let j = 0; j <= NZ; j++) { const v = j / NZ * 2 - 1, z = -27 + Math.sign(v) * (Math.abs(v) * 900 + 7600 * Math.pow(Math.abs(v), 3.2)); for (let i = 0; i <= NX; i++) { const u = i / NX, x = -150 + 420 * u + 6200 * Math.pow(u, 3); pos.push(e * (SHORE + x), ground(e, x, z), z); } }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; if (e > 0) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; obj.push(m);
  }
  let s = 4711; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  const clear = (z) => z > 60 || z < -120;
  // trees: in rows along field edges and loose clumps by the water
  { const n = 2600, g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.4 * N2(p.getX(i) * 2.3 + 5, p.getY(i) * 2.3 + p.getZ(i) * 1.7 + 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals();
    const t = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1 }), n); let c = 0; while (c < n) { const e = rnd() < 0.5 ? -1 : 1; let x = 60 + 1500 * rnd() ** 1.6, z = -27 + (rnd() - 0.5) * 2 * (90 + 2600 * rnd()); const len = 1 + Math.floor(rnd() * 14), a = rnd() < 0.5 ? 0.35 : 1.92; for (let i = 0; i < len && c < n; i++) { const xx = x + Math.cos(a) * i * 8 + rnd() * 4, zz = z + Math.sin(a) * i * 8 + rnd() * 4, h = ground(e, xx, zz), r = 2 + rnd() * 2.6; if (h < 4 || !clear(zz)) { M.makeScale(0, 0, 0); } else { P.set(e * (SHORE + xx), h + r * 0.75, zz); M.compose(P, Q.setFromAxisAngle(UP, rnd() * 6), S.set(r, r * (0.9 + rnd() * 0.5), r)); } t.setMatrixAt(c, M); t.setColorAt(c, col.setRGB(0.09 + rnd() * 0.05, 0.12 + rnd() * 0.05, 0.04 + rnd() * 0.02)); c++; } } t.castShadow = true; t.frustumCulled = false; obj.push(t); }
  // villages: plain houses with pitched roofs, a few flats and silos
  { const n = 620, body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), rg = new THREE.CylinderGeometry(0.62, 0.62, 1.06, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 0.0, 0).scale(1, 0.5, 1), roof = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), n); const towns = [[-1, 210, 330], [-1, 480, -520], [1, 190, -420], [1, 330, 420], [1, 900, 1250], [-1, 800, 1500], [1, 700, -1500], [-1, 1100, -1700]];
    for (let i = 0; i < n; i++) { const [e, cx, cz] = towns[i % towns.length], x = cx + (rnd() + rnd() - 1) * 190, z = cz + (rnd() + rnd() - 1) * 230, h = ground(e, x, z), flat = rnd() < 0.09, w = flat ? 14 : 8 + rnd() * 4, d = flat ? 34 : 10 + rnd() * 6, H = flat ? 14 + 3 * Math.floor(rnd() * 3) : 3.6 + rnd() * 1.6, yaw = Math.round(rnd() * 3) * 1.571 + 0.35; if (h < 5 || !clear(z)) { M.makeScale(0, 0, 0); body.setMatrixAt(i, M); roof.setMatrixAt(i, M); continue; }
      Q.setFromAxisAngle(UP, yaw); P.set(e * (SHORE + x), h + H / 2 - 1, z); body.setMatrixAt(i, M.compose(P, Q, S.set(w, H + 2, d))); const v = 0.45 + rnd() * 0.3; body.setColorAt(i, col.setRGB(v, v * 0.95, v * 0.85)); P.y = h + H + (flat ? -5 : 0.8); roof.setMatrixAt(i, M.compose(P, Q, S.set(w, flat ? 0.1 : w * 0.7, d))); roof.setColorAt(i, rnd() < 0.5 ? col.setRGB(0.32, 0.13, 0.08) : col.setRGB(0.22, 0.22, 0.23));
      if (rnd() < 0.5) lights.push(P.x + (rnd() - 0.5) * w, h + 2.2 + (flat ? rnd() * H : 0), z + d * 0.55); }
    for (const o of [body, roof]) { o.castShadow = true; o.frustumCulled = false; obj.push(o); } }
  if (night) { for (const e of [-1, 1]) for (let x = 20; x < 2400; x += 60) lights.push(e * (SHORE + x), ground(e, x, -54) + 9, -54); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lights, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ map: view.dot(), size: 7, color: C(0xffb469).multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); p.frustumCulled = false; obj.push(p); }
  return obj;
}
