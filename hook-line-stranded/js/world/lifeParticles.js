// Drifting things: snow, fireflies, embers, ash, pollen. All motion is in the vertex shader; the cloud is a box that
// wraps around the camera, so a few thousand points fill the whole place. Plus Puffs, a small pool of soft spray.
import * as THREE from 'three';
import { rng } from '../core/util.js';

// kind: 0 flake/ash (soft disc), 1 firefly (pulsing glow), 2 ember (streak of heat), 3 mote
const KINDS = {
  snow: { n: 14000, box: [38, 19, 38], vel: [0.55, -0.95, 0.25], swirl: 0.55, size: 0.036, color: [0.92, 0.95, 1], kind: 0, alpha: 0.95, floor: 0 },
  fireflies: { n: 150, box: [44, 5.2, 44], vel: [0.05, 0, 0.03], swirl: 1.5, size: 0.075, color: [2.1, 2.9, 0.55], kind: 1, alpha: 1, floor: 0.35, add: true },
  embers: { n: 260, box: [50, 22, 50], vel: [0.5, 0.75, 0.2], swirl: 1.1, size: 0.034, color: [5, 1.35, 0.22], kind: 2, alpha: 1, floor: 0.1, add: true },
  ash: { n: 900, box: [44, 20, 44], vel: [0.3, -0.32, 0.12], swirl: 0.9, size: 0.02, color: [0.13, 0.12, 0.12], kind: 0, alpha: 0.8, floor: 0 },
  pollen: { n: 260, box: [26, 7, 26], vel: [0.12, 0.02, 0.07], swirl: 0.6, size: 0.012, color: [1.5, 1.25, 0.8], kind: 3, alpha: 0.5, floor: 0.2, add: true },
};
export function createDrift(name, density = 1) {
  const k = KINDS[name], n = Math.round(k.n * density), r = rng(name.length * 97 + 5), seed = new Float32Array(n * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = r();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const u = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...k.box) }, uVel: { value: new THREE.Vector3(...k.vel) }, uSwirl: { value: k.swirl }, uSize: { value: k.size }, uColor: { value: new THREE.Vector3(...k.color) }, uAlpha: { value: k.alpha }, uFloor: { value: k.floor }, uScale: { value: 900 }, uLight: { value: 1 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, defines: { KIND: k.kind }, transparent: true, depthWrite: false, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */`
      uniform float uT,uSwirl,uSize,uFloor,uScale; uniform vec3 uCam,uBox,uVel; attribute vec4 aSeed; varying float vA; varying float vS;
      void main(){
        float s=.6+.8*aSeed.w; vec3 p=aSeed.xyz*uBox+uVel*uT*s;
        vec3 w=vec3(sin(uT*(.45+aSeed.x*.5)+aSeed.y*40.),sin(uT*(.37+aSeed.z*.4)+aSeed.x*40.)*.45,cos(uT*(.41+aSeed.y*.5)+aSeed.z*40.));
        w+=.35*vec3(sin(uT*1.7+aSeed.z*60.),cos(uT*1.3+aSeed.w*60.)*.6,cos(uT*1.9+aSeed.x*60.));
        p+=w*uSwirl;
        p.xz=mod(p.xz-uCam.xz+uBox.xz*.5,uBox.xz)-uBox.xz*.5+uCam.xz;
        #if KIND==1
          p.y=uFloor+abs(mod(p.y,uBox.y*2.)-uBox.y);
        #else
          float base=max(uFloor,uCam.y-uBox.y*.45); p.y=mod(p.y-base,uBox.y)+base;
        #endif
        vec4 mv=viewMatrix*vec4(p,1.); float d=-mv.z; vS=aSeed.w;
        vec3 q=abs(p-uCam)/(uBox*.5); float edge=1.-smoothstep(.75,1.,max(q.x,q.z));
        vA=edge*smoothstep(.25,1.1,d)*smoothstep(uFloor,uFloor+.25,p.y);
        #if KIND==1
          float ph=fract(uT*(.13+.12*aSeed.x)+aSeed.w*7.); vA*=smoothstep(0.,.1,ph)*(1.-smoothstep(.16,.5,ph));
        #elif KIND==2
          vA*=.45+.55*sin(uT*(5.+9.*aSeed.x)+aSeed.y*30.); vA*=1.-smoothstep(uBox.y*.5,uBox.y,p.y-uFloor);
        #elif KIND==3
          vA*=.3+.7*pow(abs(sin(uT*.6+aSeed.x*30.)),3.);
        #endif
        float px=uSize*(.6+.9*aSeed.w)*uScale/max(d,.1);
        #if KIND==1
          px*=2.6;
        #endif
        vA*=min(1.,px/1.6); gl_PointSize=clamp(px,1.6,46.); gl_Position=projectionMatrix*mv; if(vA<.004) gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uAlpha,uLight; varying float vA; varying float vS;
      void main(){
        vec2 q=gl_PointCoord*2.-1.; float r=length(q),a;
        #if KIND==1
          a=exp(-r*r*26.)*1.6+exp(-r*r*5.)*.16; a*=1.-smoothstep(.8,1.,r);
        #elif KIND==0
          // a loose clump of crystals: soft round core, faint six-fold edge, turned differently for each flake
          float g=atan(q.y,q.x)+vS*6.283; r*=1.+.1*cos(g*6.)+.07*cos(g*2.+vS*9.); a=(1.-smoothstep(.25,.9,r))*(.8+.2*cos(r*9.));
        #else
          a=1.-smoothstep(.15,1.,r);
        #endif
        a*=vA*uAlpha; if(a<.003) discard;
        gl_FragColor=vec4(uColor*uLight,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 20;
  return {
    object: points, u,
    update(t, ctx, light) { u.uT.value = t; u.uCam.value.copy(ctx.camera.position); u.uScale.value = ctx.renderer.domElement.height * 0.5 * ctx.camera.projectionMatrix.elements[5]; u.uLight.value = k.add ? 1 : light; },
    dispose() { g.dispose(); m.dispose(); },
  };
}

// Whale breath and far-off splashes: soft lit puffs with gravity and drag.
export function createPuffs(max = 520) {
  const pos = new Float32Array(max * 3), att = new Float32Array(max * 2), vel = new Float32Array(max * 3), life = new Float32Array(max), age = new Float32Array(max).fill(1e9), base = new Float32Array(max), grav = new Float32Array(max);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(att, 2));
  const u = { uScale: { value: 900 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'uniform float uScale; attribute vec2 aS; varying float vA; varying float vN; void main(){ vN=fract(float(gl_VertexID)*.618); vec4 mv=viewMatrix*vec4(position,1.); vA=aS.y; gl_PointSize=min(aS.x*uScale/max(-mv.z,.1),256.); gl_Position=aS.y>0.? projectionMatrix*mv : vec4(2.,2.,2.,1.); }',
    fragmentShader: 'uniform vec3 uLight; varying float vA; varying float vN; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; vec2 c=q*2.2+vN*37.; float n=n2(c)*.55+n2(c*2.3)*.3+n2(c*5.1)*.15, a=smoothstep(.28,.72,n*(1.25-r*.75))*(1.-r)*vA*1.5; gl_FragColor=vec4(uLight*(.82-.18*q.y),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const object = new THREE.Points(g, m); object.frustumCulled = false; object.renderOrder = 19; object.visible = false;
  let next = 0;
  return {
    object, u,
    emit(x, y, z, vx, vy, vz, size, secs, gravity = 4) { const i = next++ % max; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); base[i] = size; life[i] = secs; age[i] = 0; grav[i] = gravity; },
    update(dt, ctx) {
      let any = false;
      for (let i = 0; i < max; i++) {
        if (age[i] >= life[i]) { att[i * 2 + 1] = 0; continue; }
        any = true; age[i] += dt; const k = age[i] / life[i], d = Math.exp(-1.5 * dt), j = i * 3;
        vel[j] *= d; vel[j + 2] *= d; vel[j + 1] = vel[j + 1] * d - grav[i] * dt; for (let a = 0; a < 3; a++) pos[j + a] += vel[j + a] * dt;
        att[i * 2] = base[i] * (0.5 + 1.8 * k); att[i * 2 + 1] = pos[j + 1] < -0.3 ? 0 : 0.5 * Math.min(1, k * 8) * (1 - k);
      }
      object.visible = any; g.attributes.position.needsUpdate = any; g.attributes.aS.needsUpdate = any;
      u.uScale.value = ctx.renderer.domElement.height * 0.5 * ctx.camera.projectionMatrix.elements[5];
    },
  };
}
