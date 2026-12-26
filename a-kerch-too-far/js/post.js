// The picture's last steps: draw in high range, spread the glare of anything very bright, then tone-map to the screen.
import * as THREE from "three";
const VS = "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: "varying vec2 u;" + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const LEVELS = 5;

export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const v = (value) => ({ value });
    this.down = pass(`uniform sampler2D t;uniform vec2 px;uniform float cut,ex;void main(){vec3 c=vec3(0.);float w=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 s=min(texture2D(t,u+vec2(x,y)*px).rgb,vec3(60.));if(cut>0.){s*=ex;float l=max(s.r,max(s.g,s.b));s*=max(0.,l-cut)/max(l,1e-4);}float k=(x==0?2.:1.)*(y==0?2.:1.)/(1.+max(s.r,max(s.g,s.b))*.15);c+=s*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`, { t: v(null), px: v(new THREE.Vector2()), cut: v(0), ex: v(1) });
    this.up = pass(`uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(t,u+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*k,1.);}`, { t: v(null), px: v(new THREE.Vector2()), k: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.out = pass(`uniform sampler2D t,b;uniform float glow,time,night,wet,ex;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 q=u;if(wet>0.)q+=vec2(sin(u.y*22.+time*1.7),cos(u.x*18.+time*1.3))*.0011;vec3 c=texture2D(t,q).rgb+texture2D(b,q).rgb*glow/ex;vec2 e=u-.5;c*=1.-dot(e,e)*(.42+.2*night);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(h(u*917.+fract(time)*7.)-.5)*(.012+.012*night);}`, { t: v(null), b: v(null), glow: v(0.5), time: v(0), night: v(0), wet: v(0), ex: v(1) }, { toneMapped: true });
    this.size(4, 4, 4);
  }
  size(w, h, samples) {
    if (this.w === w && this.h === h && this.s === samples) return; Object.assign(this, { w, h, s: samples }); this.main?.dispose(); this.mips?.forEach((m) => m.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    this.mips = []; for (let i = 1; i <= LEVELS; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o));
  }
  run(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  finish(time, night, under, bloom) {
    const r = this.r, auto = r.autoClear, D = this.down.uniforms, U = this.up.uniforms, O = this.out.uniforms, M = this.mips, ex = r.toneMappingExposure;
    r.autoClear = false;
    if (bloom) {
      let src = this.main; for (let i = 0; i < LEVELS; i++) { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.cut.value = i ? 0 : 1.1; D.ex.value = ex; this.run(this.down, M[i]); src = M[i]; }
      for (let i = LEVELS - 1; i > 0; i--) { U.t.value = M[i].texture; U.px.value.set(1 / M[i].width, 1 / M[i].height); U.k.value = 0.85; this.run(this.up, M[i - 1]); }
    }
    O.t.value = this.main.texture; O.b.value = M[0].texture; O.glow.value = bloom ? (night ? 0.34 : 0.22) : 0; O.time.value = time % 100; O.night.value = night ? 1 : 0; O.wet.value = under ? 1 : 0; O.ex.value = ex;
    this.run(this.out, null); r.autoClear = auto;
  }
}
